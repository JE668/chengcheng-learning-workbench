import { makeRng } from '@/lib/ga-engine';

/**
 * 影子时钟（shadow-clock）的规则层：纯函数、只看种子，不碰 DOM 与时间。
 *
 * 知识点：一天里太阳从东边升起、西边落下，杆子的影子朝相反方向；
 * 太阳越高影子越短，正午几乎就在杆子底下。
 */

export type ShadowDir = 'left' | 'right' | 'center';

/** 一张影子卡：往哪边倒 + 有多长（1 最短，3 最长） */
export interface ShadowShape {
  dir: ShadowDir;
  len: 1 | 2 | 3;
}

export interface ShadowRound {
  hour: number;
  /** 太阳在哪：上午在东、下午在西、正午在头顶 */
  sunSide: 'east' | 'west' | 'noon';
  /** 木牌上摆着的影子卡（只有一张是对的） */
  cards: ShadowShape[];
  prompt: string;
}

export interface ShadowLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要摆对几个时刻 */
  goal: number;
  /** 蜡烛：拖错一次灭一根，灭完就收工 */
  candles: number;
  /** 台面上摆几张影子卡 */
  cards: number;
}

export const SHADOW_LEVELS: ShadowLevelConfig[] = [
  { name: '学徒', title: '看影学徒', tag: '3 个时刻 · 3 支蜡烛 · 4 张影子', goal: 3, candles: 3, cards: 4 },
  { name: '巧匠', title: '看影巧匠', tag: '4 个时刻 · 3 支蜡烛 · 5 张影子', goal: 4, candles: 3, cards: 5 },
  { name: '大师', title: '看影大师', tag: '5 个时刻 · 2 支蜡烛 · 6 张影子', goal: 5, candles: 2, cards: 6 },
];

export const SHADOW_BASE_SCORE = 13;
export const SHADOW_STREAK_BONUS = 2;
export const SHADOW_PERFECT_BONUS = 9;
export const SHADOW_WIN_CANDLE_BONUS = 10;

/** 一天里可以出题的整点（6 点到 18 点） */
export const SHADOW_HOURS: readonly number[] = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

export function normalizeShadowLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function shadowConfig(level?: number): ShadowLevelConfig {
  return SHADOW_LEVELS[normalizeShadowLevel(level) - 1];
}

/** 这个整点的太阳在哪一边 */
export function sunSideOf(hour: number): 'east' | 'west' | 'noon' {
  const h = Math.trunc(hour);
  if (h < 12) return 'east';
  if (h > 12) return 'west';
  return 'noon';
}

/** 这个整点杆子的影子应该往哪边倒、多长 */
export function shadowOf(hour: number): ShadowShape {
  const h = Math.trunc(hour);
  const side = sunSideOf(h);
  const away = Math.abs(12 - h);
  const len: 1 | 2 | 3 = away === 0 ? 1 : away <= 2 ? 2 : 3;
  const dir: ShadowDir = side === 'east' ? 'left' : side === 'west' ? 'right' : 'center';
  return { dir, len };
}

export function clockText(hour: number): string {
  const h = Math.trunc(hour);
  if (h === 12) return '中午 12 点';
  if (h === 0) return '半夜 12 点';
  return (h < 12 ? '上午 ' : '下午 ') + (h > 12 ? h - 12 : h) + ' 点';
}

function sameShape(a: ShadowShape, b: ShadowShape): boolean {
  return a.dir === b.dir && a.len === b.len;
}

/** 影子卡的候选池：3 个方向 × 3 种长度 */
const ALL_SHAPES: ShadowShape[] = (['left', 'center', 'right'] as const).flatMap((dir) =>
  ([1, 2, 3] as const).map((len) => ({ dir, len })),
);

export function buildShadowRun(seed: number, level?: number): ShadowRound[] {
  const lv = normalizeShadowLevel(level);
  const cfg = SHADOW_LEVELS[lv - 1];
  const rng = makeRng((seed >>> 0) || 1);
  const hours = rng.shuffle(SHADOW_HOURS.slice()).slice(0, cfg.goal);

  return hours.map((hour, index) => {
    const answer = shadowOf(hour);
    const others = ALL_SHAPES.filter((s) => !sameShape(s, answer));
    // 先塞两张「像但不对」的：方向对长度错、长度对方向错，再随机补满。
    const picks: ShadowShape[] = [];
    const sameDir = others.find((s) => s.dir === answer.dir);
    if (sameDir) picks.push(sameDir);
    const sameLen = others.find((s) => s.len === answer.len && s.dir !== answer.dir && !picks.some((p) => sameShape(p, s)));
    if (sameLen) picks.push(sameLen);
    for (const s of rng.shuffle(others.slice())) {
      if (picks.length >= cfg.cards - 1) break;
      if (picks.some((p) => sameShape(p, s))) continue;
      picks.push(s);
    }
    const cards = rng.shuffle([answer, ...picks.slice(0, cfg.cards - 1)]);
    const side = sunSideOf(hour);
    const sunWord = side === 'east' ? '在东边' : side === 'west' ? '在西边' : '正好在头顶';
    const prompt =
      '第 ' + (index + 1) + ' 个时刻：' + clockText(hour) + '，太阳' + sunWord + '。把杆子该有的影子拖到地上。';
    return { hour, sunSide: side, cards, prompt };
  });
}
