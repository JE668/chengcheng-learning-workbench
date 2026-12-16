/**
 * spot-difference 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
const EMOJIS = [
  '🍎',
  '🍌',
  '🍇',
  '🍓',
  '🍊',
  '🍉',
  '🍑',
  '🍒',
  '🥝',
  '🍍',
  '🐶',
  '🐱',
  '🐰',
  '🐻',
  '🐼',
  '🐯',
  '🦁',
  '🐸',
  '🐵',
  '🐷',
  '🌸',
  '🌻',
  '🌟',
  '⭐',
  '🌈',
  '🔥',
  '💧',
  '🌙',
  '☀️',
  '🍀',
  '🚗',
  '🚀',
  '⚽',
  '🎈',
  '🎁',
  '📚',
  '🎈',
  '🍔',
  '🍕',
  '🐟',
];

export const TOTAL_ROUNDS = 6;
export const BATTERY = 10;

export type Rng = ReturnType<typeof makeRng>;

export interface Round {
  left: string[];
  right: string[];
  diff: number; // 左右不一致的格子下标
  cols: number;
}

/** 生成一关（确定性）。 */
export function makeRound(rng: Rng, level: number): Round {
  const size = level === 1 ? 12 : level === 2 ? 20 : 30;
  const cols = level === 1 ? 4 : level === 2 ? 5 : 6;
  const base: string[] = [];
  for (let i = 0; i < size; i++) base.push(rng.pick(EMOJIS));
  const diff = rng.int(0, size - 1);
  const right = [...base];
  let replacement = rng.pick(EMOJIS);
  let guard = 0;
  while (replacement === base[diff] && guard++ < 50) replacement = rng.pick(EMOJIS);
  right[diff] = replacement;
  return { left: base, right, diff, cols };
}
