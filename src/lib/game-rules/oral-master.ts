/**
 * oral-master 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export interface OralQuestion {
  prompt: string;
  answer: number;
}

export type Rng = ReturnType<typeof makeRng>;

/** 按难度档生成一题（level: 0/1/2，确定性 rng）。 */
export function genQ(rng: Rng, level: number): OralQuestion {
  const ri = (n: number) => rng.int(0, n - 1);
  if (level === 0) {
    // 10 以内加法
    const a = 1 + ri(9);
    const b = 1 + ri(9);
    return { prompt: a + ' + ' + b, answer: a + b };
  }
  if (level === 1) {
    // 20 以内加减（结果恒非负）
    const a = 5 + ri(15);
    if (rng.chance(0.5)) {
      const b = 1 + ri(Math.min(9, 20 - a));
      return { prompt: a + ' + ' + b, answer: a + b };
    }
    const b = 1 + ri(a - 1);
    return { prompt: a + ' - ' + b, answer: a - b };
  }
  // level 2：50 以内加减 + 乘法口诀混合
  if (rng.chance(0.4)) {
    const a = 2 + ri(8);
    const b = 2 + ri(8);
    return { prompt: a + ' × ' + b, answer: a * b };
  }
  const a = 10 + ri(40);
  if (rng.chance(0.5)) {
    const b = 5 + ri(20);
    return { prompt: a + ' + ' + b, answer: a + b };
  }
  const b = 1 + ri(a - 5);
  return { prompt: a + ' - ' + b, answer: a - b };
}

/** 数字键盘 0-9 + 退格。口算达人只输入非负整数答案。 */
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '退', '0', '✓'];

export const TOTAL_SECONDS = 60;
export const BATTERY = 20;

/** 复盘用的题型标签：加法 / 减法 / 乘法口诀。 */
export function oralTag(q: OralQuestion): string {
  if (q.prompt.includes('×')) return '乘法口诀';
  if (q.prompt.includes('-')) return '减法';
  return '加法';
}
