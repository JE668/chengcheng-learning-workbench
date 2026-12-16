/**
 * letter-adventure 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const al = 'abcdefghijklmnopqrstuvwxyz';

export type Round = { seq: string[]; hiddenAt: number; answer: string; choices: string[] };

/** 生成一题「字母表挖空」（确定性）。 */
export function makeRound(
  rng: ReturnType<typeof makeRng>,
  mode: 'upper' | 'lower' | 'mixed'
): Round {
  const pool = mode === 'upper' ? AL : mode === 'lower' ? al : rng.chance(0.5) ? AL : al;
  const idx = rng.int(2, pool.length - 3);
  const seq = pool.slice(idx - 2, idx + 3).split('');
  const hiddenAt = 2;
  const answer = seq[hiddenAt];
  const others = pool.split('').filter((c) => c !== answer);
  const choices = rng.shuffle([answer, ...rng.shuffle(others).slice(0, 3)]);
  return { seq, hiddenAt, answer, choices };
}

export const MODE: Record<number, 'upper' | 'lower' | 'mixed'> = {
  1: 'upper',
  2: 'lower',
  3: 'mixed',
};
export const TOTAL: Record<number, number> = { 1: 12, 2: 14, 3: 16 };
export const TIME: Record<number, number> = { 1: 90, 2: 80, 3: 70 };
export const BATTERY = 10;
