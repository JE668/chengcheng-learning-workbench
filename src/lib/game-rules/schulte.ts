/**
 * schulte 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export type Rng = ReturnType<typeof makeRng>;

export function makeGrid(rng: Rng, size: number): number[] {
  return rng.shuffle(Array.from({ length: size * size }, (_, i) => i + 1));
}

export const SIZE = [3, 4, 5];
export const BASE = [120, 200, 320];
export const BATTERY = 10;
