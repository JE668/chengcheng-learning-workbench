/**
 * angle-magic 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
const TARGETS = [30, 45, 60, 90, 120, 135, 150];
export const ROUNDS: Record<number, number> = { 1: 5, 2: 7, 3: 10 };
export const TOL: Record<number, { great: number; good: number; ok: number }> = {
  1: { great: 5, good: 10, ok: 18 },
  2: { great: 4, good: 8, ok: 15 },
  3: { great: 3, good: 6, ok: 12 },
};
export const BATTERY = 10;

export type Round = { target: number };

/** 生成一局的全部靶角度（确定性）。 */
export function makeRounds(rng: ReturnType<typeof makeRng>, total: number): Round[] {
  const pool = rng.shuffle(TARGETS);
  return Array.from({ length: total }, (_, i) => ({ target: pool[i % pool.length] }));
}

/** 复盘用题型标签：目标角是锐角、直角还是钝角。 */
export function angleTag(round: { target: number }): string {
  const t = round.target;
  if (t < 90) return '锐角';
  if (t === 90) return '直角';
  return '钝角';
}
