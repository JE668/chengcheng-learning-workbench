/**
 * math-challenge 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
interface Problem {
  text: string;
  answer: number;
  choices: number[];
}

/** 保留旧导出：题目生成器仍被单测与「练习模式」复用。 */
export function makeProblem(rng: ReturnType<typeof makeRng>, lv: number): Problem {
  const range = [10, 20, 50][Math.min(2, Math.max(0, lv - 1))];
  const ops = lv >= 2 ? ['+', '-'] : ['+'];
  const op = rng.pick(ops);
  let a = rng.int(1, range);
  let b = rng.int(1, range);
  if (op === '-') {
    if (a < b) [a, b] = [b, a];
  }
  const ans = op === '+' ? a + b : a - b;
  const text = `${a} ${op} ${b} = ?`;
  const candidates = new Set<number>([ans]);
  const near = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
  for (const c of rng.shuffle(near)) {
    if (candidates.size >= 4) break;
    if (c >= 0 && c !== ans) candidates.add(c);
  }
  while (candidates.size < 4) {
    const d = rng.int(0, range * 2);
    if (d !== ans) candidates.add(d);
  }
  return { text, answer: ans, choices: rng.shuffle([...candidates]) };
}

/** 电量上限随档位变化（纯函数，可单测）。 */
export function maxBatteryFor(lv: number): number {
  return [10, 9, 8][Math.min(2, Math.max(0, lv - 1))];
}

/** 第 round 关的目标和（0 起算）：10 / 20 / 30…，档位越高起步越大。 */
export function targetFor(lv: number, round: number): number {
  const base = [10, 12, 14][Math.min(2, Math.max(0, lv - 1))];
  return base + round * 10;
}

/** 箱子里的数字：档位越高单位数越大，保证「凑」有多种解法。 */
export function crateValue(rng: ReturnType<typeof makeRng>, lv: number): number {
  const max = [6, 8, 9][Math.min(2, Math.max(0, lv - 1))];
  return rng.int(1, max);
}

/** 累计和与目标的三种关系 —— 越界判定只此一处。 */
export function judgePick(total: number, target: number): 'under' | 'hit' | 'over' {
  if (total === target) return 'hit';
  return total > target ? 'over' : 'under';
}
export interface Crate {
  id: number;
  value: number;
}

export const SLOTS = 6;
export const SPAWN_MS = 1600;
export const SECONDS = 60;
/** 首帧固定箱体：SSR 与客户端首帧必须一致，挂载后才换成种子随机。 */
export const INITIAL_CRATES: Crate[] = [3, 5, 2, 6, 1, 4].map((value, id) => ({ id, value }));

/** 复盘用的题型标签：这一关在凑多少。 */
export function targetTag(target: number): string {
  return '凑 ' + target;
}
