/**
 * compare-balance 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export interface Round {
  a: number;
  b: number;
  answer: '>' | '<' | '=';
  choices: ('>' | '<' | '=')[];
}

/** 种子出题：a/b 在档位范围内，答案必是三者之一。 */
export function makeRound(rng: ReturnType<typeof makeRng>, lv: number): Round {
  const range = [20, 50, 100][Math.min(2, Math.max(0, lv - 1))];
  const a = rng.int(1, range);
  const b = rng.int(1, range);
  const answer: '>' | '<' | '=' = a > b ? '>' : a < b ? '<' : '=';
  return { a, b, answer, choices: rng.shuffle(['>', '<', '=']) };
}

/** 天平倾角（度）：差值越大越斜，封顶 18°。纯函数，可单测。 */
export function tiltDeg(a: number, b: number): number {
  const diff = a - b;
  const span = Math.max(a, b, 1);
  const t = Math.max(-1, Math.min(1, diff / span));
  return Math.round(t * 18);
}

export const TOTAL = 12;
export const TIME: Record<number, number> = { 1: 60, 2: 50, 3: 45 };
