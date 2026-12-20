/**
 * count-challenge 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export type Rng = ReturnType<typeof makeRng>;
type Round =
  | { type: 'count'; count: number; prompt: string }
  | { type: 'skip'; count: number; prompt: string; seq: number[] };

export function makeRound(rng: Rng, level: number): Round {
  if (level <= 3) {
    // 第四轮 D+E 审查：上限从 20 降到 12 —— 此前高分支渲染 ⭐/🌙 交替图形，
    // 按「数星星」的题意数永远不等于答案（星星只有一半）。
    const count = rng.int(1, 12);
    return { type: 'count', count, prompt: '数一数有多少颗星星？' };
  } else if (level <= 6) {
    const start = rng.int(1, 10);
    const step = rng.pick([2, 5]);
    const seq = Array.from({ length: 5 }, (_, i) => start + i * step);
    return {
      type: 'skip',
      count: seq[seq.length - 1],
      prompt: `从 ${start} 开始，每次加 ${step}，最后一个数是几？`,
      seq,
    };
  }
  // 高分支改为等差数列续数（原「数 21~50 个月亮」最多渲染 40 个图形，
  // 51~60 只显示「+N」文本，孩子无法数出来 —— 不可解题）。
  const start = rng.int(2, 10);
  const step = rng.pick([3, 4, 5]);
  const seq = Array.from({ length: 4 }, (_, i) => start + i * step);
  return {
    type: 'skip',
    count: seq[seq.length - 1],
    prompt: `从 ${start} 开始，每次加 ${step}，最后一个数是几？`,
    seq,
  };
}

export const TIME: Record<number, number> = { 1: 100, 2: 90, 3: 80 };
export const TOTAL = 10;
export const BATTERY = 10;

/** 复盘用题型标签：一个一个数，还是跳着数（每次加 2/3/4/5）。 */
export function countTag(round: { type: 'count' | 'skip' }): string {
  return round.type === 'skip' ? '跳着数' : '一个一个数';
}
