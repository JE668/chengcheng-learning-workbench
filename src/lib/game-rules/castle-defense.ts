import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

/**
 * 口算守城（castle-defense）纯规则层。
 *
 * 怪物一波一波往城门走，每一波怪物身上挂着一道口算题：
 * 答对 = 一炮把它轰回去；答错 = 它撞破一段城墙，城墙少了就打不下去了。
 * 城墙全破这一局就守不住，撑到最后按剩下的城墙结算奖励。
 *
 * 全部是纯函数：只依赖 seed 与档位，不读时间、不碰 DOM。
 */

type Rng = ReturnType<typeof makeRng>;

export interface DefenseQuestion {
  /** 题面，例如 '37 + 26 = ?'。 */
  text: string;
  /** 正确答案。 */
  answer: number;
  /** 四个炮位上的数字，含正确答案。 */
  options: number[];
  /** 正确炮位的下标。 */
  answerIndex: number;
}

export interface DefenseWave {
  /** 第几波，从 1 开始。 */
  id: number;
  /** 这一波怪物长什么样。 */
  monster: string;
  /** 怪物离城门还有几格（纯展示用，越近越危险）。 */
  distance: number;
  question: DefenseQuestion;
  orderLine: string;
}

export interface DefenseLevel {
  name: string;
  title: string;
  tag: string;
  /** 一共要挡下几波。 */
  goal: number;
  /** 城墙一共几段，答错一次破一段。 */
  walls: number;
  /** 这一档出的题型：1 加减小数、2 表内乘除、3 两位数乘一位。 */
  ops: 1 | 2 | 3;
}

export const DEFENSE_LEVELS: DefenseLevel[] = [
  {
    name: '城门巡逻',
    title: '城门巡逻',
    tag: '8 波 · 4 段城墙 · 20 以内加减',
    goal: 8,
    walls: 4,
    ops: 1,
  },
  {
    name: '城墙守卫',
    title: '城墙守卫',
    tag: '10 波 · 3 段城墙 · 百以内加减与乘法表',
    goal: 10,
    walls: 3,
    ops: 2,
  },
  {
    name: '总城防',
    title: '总城防',
    tag: '12 波 · 3 段城墙 · 两位数乘一位',
    goal: 12,
    walls: 3,
    ops: 3,
  },
];

export const DEFENSE_BASE_SCORE = 12;
export const DEFENSE_STREAK_BONUS = 2;
export const DEFENSE_PERFECT_BONUS = 8;
export const DEFENSE_WIN_WALL_BONUS = 10;
export const MAX_DEFENSE_ACTIONS = 200;

export const DEFENSE_MONSTERS = ['👾', '🐗', '🦂', '🐍', '🦇', '👹', '🐺', '🕷️'] as const;

export function normalizeDefenseLevel(level?: number): 1 | 2 | 3 {
  const lv = Math.floor(Number(level) || 1);
  return (lv < 1 ? 1 : lv > 3 ? 3 : lv) as 1 | 2 | 3;
}

export function defenseConfig(level?: number): DefenseLevel {
  return DEFENSE_LEVELS[normalizeDefenseLevel(level) - 1];
}

/** 按档位出一道题（不含选项）。 */
function makeQuestion(rng: Rng, ops: 1 | 2 | 3): { text: string; answer: number } {
  if (ops === 1) {
    if (rng.int(0, 1) === 0) {
      const a = rng.int(1, 10);
      const b = rng.int(1, Math.max(1, 20 - a));
      return { text: a + ' + ' + b + ' = ?', answer: a + b };
    }
    const a = rng.int(2, 20);
    const b = rng.int(1, a - 1);
    return { text: a + ' − ' + b + ' = ?', answer: a - b };
  }
  if (ops === 2) {
    const kind = rng.int(0, 2);
    if (kind === 0) {
      const a = rng.int(10, 60);
      const b = rng.int(5, 100 - a);
      return { text: a + ' + ' + b + ' = ?', answer: a + b };
    }
    if (kind === 1) {
      const a = rng.int(20, 100);
      const b = rng.int(2, a - 1);
      return { text: a + ' − ' + b + ' = ?', answer: a - b };
    }
    const a = rng.int(2, 9);
    const b = rng.int(2, 9);
    return { text: a + ' × ' + b + ' = ?', answer: a * b };
  }
  if (rng.int(0, 1) === 0) {
    const a = rng.int(12, 49);
    const b = rng.int(2, 9);
    return { text: a + ' × ' + b + ' = ?', answer: a * b };
  }
  const b = rng.int(2, 9);
  const q = rng.int(2, 12);
  return { text: b * q + ' ÷ ' + b + ' = ?', answer: q };
}

/** 给答案配三个挨得很近的干扰项，打乱后返回。 */
function withOptions(rng: Rng, answer: number): { options: number[]; answerIndex: number } {
  const pool: number[] = [];
  for (const delta of [1, -1, 2, -2, 3, -3, 5, -5, 10, -10]) {
    const value = answer + delta;
    if (value >= 0 && !pool.includes(value)) pool.push(value);
  }
  const picked = rng.shuffle(pool).slice(0, 3);
  const options = rng.shuffle([answer, ...picked]);
  return { options, answerIndex: options.indexOf(answer) };
}

export function defenseOrderLine(id: number, monster: string): string {
  return '第 ' + id + ' 波：' + monster + ' 冲过来了，算出口算，点对的炮位把它轰回去。';
}

export function buildDefenseRun(seed: number, level?: number, focus?: string): DefenseWave[] {
  const cfg = defenseConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  const waves: DefenseWave[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < cfg.goal; i++) {
    let made = makeQuestion(rng, cfg.ops);
    let guard = 0;
    while (seen.has(made.text) && guard < 30) {
      made = makeQuestion(rng, cfg.ops);
      guard++;
    }
    seen.add(made.text);
    const { options, answerIndex } = withOptions(rng, made.answer);
    const monster = DEFENSE_MONSTERS[i % DEFENSE_MONSTERS.length];
    const id = i + 1;
    waves.push({
      id,
      monster,
      distance: Math.max(1, cfg.goal - i + 1),
      question: { text: made.text, answer: made.answer, options, answerIndex },
      orderLine: defenseOrderLine(id, monster),
    });
  }
  return focusFirst(waves, focus ?? '', (w) => defenseTag(w.question));
}

/** 复盘用的题型标签：从题面看出这是哪一类算式。 */
export function defenseTag(q: DefenseQuestion): string {
  if (q.text.includes('×')) return '乘法';
  if (q.text.includes('÷')) return '除法';
  if (q.text.includes('-')) return '减法';
  return '加法';
}
