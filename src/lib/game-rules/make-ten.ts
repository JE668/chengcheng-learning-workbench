/**
 * make-ten 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export type Rng = ReturnType<typeof makeRng>;

export type Q = {
  kind: 'compose' | 'break' | 'carry' | 'borrow' | 'mixed';
  text: string;
  frames: number[]; // 每个十格阵已填点数（每阵 10 格）
  answer: number;
  choices: number[];
};

/** 在 [min,max] 里造 4 个互不重复、且都 ≥0 的选项（正确项必在其中）。 */
function makeChoices(rng: Rng, answer: number, min: number, max: number): number[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < 4 && guard++ < 200) {
    const d = rng.int(min, max);
    if (d >= 0) set.add(d);
  }
  return rng.shuffle([...set]);
}

// L1：凑十法：a + ? = 10（或 ? + a = 10）
function makeComposeProblem(rng: Rng): Q {
  const n = rng.int(1, 9);
  const answer = 10 - n;
  const flip = rng.chance(0.5);
  const text = flip ? `${n} + ? = 10` : `? + ${n} = 10`;
  const pool: number[] = [];
  for (let d = 1; d <= 9; d++) if (d !== answer) pool.push(d);
  const choices = rng.shuffle([answer, ...rng.shuffle(pool).slice(0, 3)]);
  return { kind: 'compose', text, frames: [n], answer, choices };
}
// L2：破十法：退位减法 11~18 - s（个位比减数小，需拆 10）
function makeBreakProblem(rng: Rng): Q {
  const M = rng.int(11, 18);
  const r = M % 10; // 1..8
  const s = rng.int(r + 1, 9);
  const answer = M - s;
  return {
    kind: 'break',
    text: `${M} − ${s} = ?`,
    frames: [10, r],
    answer,
    choices: makeChoices(rng, answer, 0, 9),
  };
}
// L3：进位加法：a + b，a,b 各 6~9，和 11~18
function makeCarryProblem(rng: Rng): Q {
  const a = rng.int(6, 9);
  const b = rng.int(6, 9);
  const answer = a + b;
  return {
    kind: 'carry',
    text: `${a} + ${b} = ?`,
    frames: [a, b],
    answer,
    choices: makeChoices(rng, answer, 9, 18),
  };
}
// L4：退位减法（两位数减一位数，个位不够减需借位）20~49 范围
function makeBorrowProblem(rng: Rng): Q {
  const tens = rng.int(2, 4);
  const ones = rng.int(0, 8);
  const M = tens * 10 + ones;
  const s = rng.int(ones + 1, 9);
  const answer = M - s;
  return {
    kind: 'borrow',
    text: `${M} − ${s} = ?`,
    frames: [],
    answer,
    choices: makeChoices(rng, answer, 10, 39),
  };
}
// L5：混合运算（两步，20 以内加减混合）
function makeMixedProblem(rng: Rng): Q {
  const a = rng.int(1, 9);
  const b = rng.int(1, 9);
  const sum = a + b;
  const c = rng.int(1, Math.max(1, sum - 1));
  const answer = sum - c;
  return {
    kind: 'mixed',
    text: `${a} + ${b} − ${c} = ?`,
    frames: [],
    answer,
    choices: makeChoices(rng, answer, 1, 15),
  };
}

export function makeProblem(rng: Rng, lv: number): Q {
  if (lv <= 1) return makeComposeProblem(rng);
  if (lv === 2) return makeBreakProblem(rng);
  if (lv === 3) return makeCarryProblem(rng);
  if (lv === 4) return makeBorrowProblem(rng);
  return makeMixedProblem(rng);
}

export const LEVEL_TIME = [80, 75, 70, 65, 60];
export const BATTERY = 10;

/** 复盘用题型标签：五种题各叫一个名字，错了要能点名是哪一种。 */
const KIND_TAG: Record<Q['kind'], string> = {
  compose: '凑十法',
  break: '破十法',
  carry: '进位加',
  borrow: '退位减',
  mixed: '混合',
};

export function kindTag(q: Q): string {
  return KIND_TAG[q.kind] ?? '凑十法';
}
