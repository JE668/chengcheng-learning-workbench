/** 节拍算数：连续 N 拍，每拍一道口算，孩子敲出答案的个位。
 *
 * timing-arcade 的玩法外壳，但判分完全离散：客户端计时器决定这一拍是否发出
 * skip 事件，服务端只重放 ['tap', digit] / ['skip'] 序列，时间不参与判分。
 */

import { makeRng } from '@/lib/ga-engine';

export interface BeatStep {
  id: number;
  text: string;
  answer: number;
  /** 要敲的数字（答案的个位） */
  digit: number;
}

export interface BeatLevel {
  name: string;
  title: string;
  tag: string;
  /** 这一档要打完几拍 */
  goal: number;
  /** 踩空几拍就下场 */
  misses: number;
  /** 每拍给多少毫秒（只影响客户端，不进判分） */
  msPerBeat: number;
}

export const BEAT_LEVELS: BeatLevel[] = [
  {
    name: '晨间鼓点',
    title: '20 以内',
    tag: '8 拍 · 3 次踩空 · 每拍 4 秒',
    goal: 8,
    misses: 3,
    msPerBeat: 4000,
  },
  {
    name: '午后鼓点',
    title: '100 以内',
    tag: '10 拍 · 3 次踩空 · 每拍 3.5 秒',
    goal: 10,
    misses: 3,
    msPerBeat: 3500,
  },
  {
    name: '夜场鼓点',
    title: '两位数乘除',
    tag: '12 拍 · 2 次踩空 · 每拍 3 秒',
    goal: 12,
    misses: 2,
    msPerBeat: 3000,
  },
];

export const BEAT_BASE_SCORE = 12;
export const BEAT_STREAK_BONUS = 2;
export const BEAT_PERFECT_BONUS = 8;
export const BEAT_WIN_MISS_BONUS = 10;
/** 上限按最坏情况留足：12 拍 × (10 次敲错 + 1) ≈ 132，再给两倍余量。 */
export const MAX_BEAT_ACTIONS = 300;

export function normalizeBeatLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function beatConfig(level?: number): BeatLevel {
  return BEAT_LEVELS[normalizeBeatLevel(level) - 1];
}

export function beatOrderLine(index: number): string {
  return '第 ' + index + ' 拍：看清算式，敲出答案的个位，别踩空拍。';
}

type Op = '+' | '\u2212' | '×' | '÷';

function makeStep(
  rng: ReturnType<typeof makeRng>,
  level: 1 | 2 | 3
): { text: string; answer: number } {
  const pick = rng.pick.bind(rng);
  const int = rng.int.bind(rng);
  let a = 0;
  let b = 0;
  let op: Op = '+';
  let answer = 0;

  if (level === 1) {
    if (rng.chance(0.5)) {
      a = int(1, 9);
      b = int(1, 9);
      op = '+';
      answer = a + b;
    } else {
      a = int(3, 9);
      b = int(1, a - 1);
      op = '\u2212';
      answer = a - b;
    }
  } else if (level === 2) {
    const kind = pick(['add', 'sub', 'mul'] as const);
    if (kind === 'add') {
      a = int(10, 60);
      b = int(2, 39);
      op = '+';
      answer = a + b;
    } else if (kind === 'sub') {
      a = int(20, 99);
      b = int(2, a - 5);
      op = '\u2212';
      answer = a - b;
    } else {
      a = int(2, 9);
      b = int(2, 9);
      op = '×';
      answer = a * b;
    }
  } else {
    const kind = pick(['mul', 'div', 'add'] as const);
    if (kind === 'mul') {
      a = int(12, 49);
      b = int(2, 9);
      op = '×';
      answer = a * b;
    } else if (kind === 'div') {
      b = int(2, 9);
      answer = int(2, 12);
      a = b * answer;
      op = '÷';
    } else {
      a = int(120, 640);
      b = int(12, 99);
      op = '+';
      answer = a + b;
    }
  }

  return { text: a + ' ' + op + ' ' + b + ' = ?', answer };
}

export interface BeatRound extends BeatStep {
  orderLine: string;
}

export function buildBeatRun(seed: number, level?: number): BeatRound[] {
  const lv = normalizeBeatLevel(level);
  const cfg = BEAT_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const out: BeatRound[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (out.length < cfg.goal && guard < cfg.goal * 40) {
    guard += 1;
    const step = makeStep(rng, lv);
    if (seen.has(step.text)) continue;
    seen.add(step.text);
    const id = out.length + 1;
    out.push({
      id,
      text: step.text,
      answer: step.answer,
      digit: step.answer % 10,
      orderLine: beatOrderLine(id),
    });
  }
  return out;
}
