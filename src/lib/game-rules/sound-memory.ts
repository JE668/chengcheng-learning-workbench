/**
 * sound-memory 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export const TOTAL_ROUNDS = 5;
export const BATTERY = 10;

/** 四只萌可鼓：序列只用 0..PAD_COUNT-1，孩子靠听音高分辨，不靠数字。 */
export const PAD_COUNT = 4;

export type Rng = ReturnType<typeof makeRng>;

/** 生成一串数字（确定性）。 */
export function makeSeq(rng: Rng, len: number): number[] {
  const s: number[] = [];
  for (let i = 0; i < len; i++) s.push(rng.int(0, PAD_COUNT - 1));
  return s;
}
