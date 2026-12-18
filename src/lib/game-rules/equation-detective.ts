import { makeRng } from '@/lib/ga-engine';

/** 算式侦探：一条多步算式里有且只有一处算错，孩子要圈出第一处错行。 */

export type EqOp = '+' | '-' | '×';

export interface EqLine {
  text: string;
  value: number;
}

export interface EqCase {
  id: number;
  lines: EqLine[];
  wrongIndex: number;
  truth: number;
  orderLine: string;
}

export interface EqLevel {
  name: string;
  title: string;
  tag: string;
  cases: number;
  misses: number;
  steps: number;
  start: number;
  add: number;
  mul: number;
  cap: number;
}

export const EQ_LEVELS: EqLevel[] = [
  {
    name: '学徒',
    title: '作业本巡逻',
    tag: '3 步加减 · 6 案',
    cases: 6,
    misses: 3,
    steps: 3,
    start: 42,
    add: 30,
    mul: 9,
    cap: 99,
  },
  {
    name: '伙计',
    title: '算术侦探社',
    tag: '4 步含乘法 · 8 案',
    cases: 8,
    misses: 3,
    steps: 4,
    start: 60,
    add: 30,
    mul: 9,
    cap: 999,
  },
  {
    name: '店长',
    title: '算式审计科',
    tag: '5 步混合运算 · 10 案',
    cases: 10,
    misses: 2,
    steps: 5,
    start: 60,
    add: 40,
    mul: 9,
    cap: 9999,
  },
];

export const EQ_BASE_SCORE = 12;
export const EQ_STREAK_BONUS = 2;
export const EQ_PERFECT_BONUS = 6;
export const EQ_WIN_MISS_BONUS = 10;
export const MAX_EQ_ACTIONS = 200;

const OP_SETS: Record<number, EqOp[]> = {
  1: ['+', '-', '+'],
  2: ['+', '×', '-', '+'],
  3: ['×', '+', '-', '+', '×'],
};

export const EQ_SYMBOL: Record<EqOp, string> = { '+': '+', '-': '−', '×': '×' };

export function normalizeEqLevel(level?: number): 1 | 2 | 3 {
  const lv = Math.floor(Number(level) || 1);
  if (lv < 1) return 1;
  if (lv > 3) return 3;
  return lv as 1 | 2 | 3;
}

export function eqConfig(level?: number): EqLevel {
  return EQ_LEVELS[normalizeEqLevel(level) - 1];
}

export function eqOrderLine(index: number): string {
  return '第 ' + index + ' 案：这串算式里有一行算错了，圈出第一处错行。';
}

function nextValue(op: EqOp, prev: number, b: number): number {
  if (op === '+') return prev + b;
  if (op === '-') return prev - b;
  return prev * b;
}

function makeOneCase(
  rng: ReturnType<typeof makeRng>,
  cfg: EqLevel,
  level: 1 | 2 | 3
): Omit<EqCase, 'id' | 'orderLine'> {
  const ops = OP_SETS[level];
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const start = rng.int(12, cfg.start);
    const nums: number[] = [];
    let ok = true;
    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      if (op === '+') {
        nums.push(rng.int(2, cfg.add));
      } else if (op === '-') {
        nums.push(rng.int(2, cfg.add));
      } else {
        nums.push(rng.int(2, cfg.mul));
      }
    }
    const good = chainValuesSafe(start, ops, nums, cfg.cap);
    if (!good) continue;
    const values = good;

    const wrongAt = rng.int(0, ops.length - 1);
    const delta = rng.int(1, 9) * (rng.int(0, 1) === 0 ? -1 : 1);
    const wrongValue = values[wrongAt] + delta;
    if (wrongValue < 0 || wrongValue === values[wrongAt]) continue;

    // 从错行开始，用错值重算后面的行，保证只有第一处错
    const rest: number[] = [];
    let prev = wrongValue;
    for (let i = wrongAt + 1; i < ops.length; i += 1) {
      prev = nextValue(ops[i], prev, nums[i]);
      if (prev < 0 || prev > cfg.cap) {
        ok = false;
        break;
      }
      rest.push(prev);
    }
    if (!ok) continue;

    const shown = values.slice();
    shown[wrongAt] = wrongValue;
    for (let i = 0; i < rest.length; i += 1) shown[wrongAt + 1 + i] = rest[i];

    const lines: EqLine[] = [];
    let base = start;
    for (let i = 0; i < ops.length; i += 1) {
      lines.push({
        text:
          String(base) + ' ' + EQ_SYMBOL[ops[i]] + ' ' + String(nums[i]) + ' = ' + String(shown[i]),
        value: shown[i],
      });
      base = shown[i];
    }

    return { lines, wrongIndex: wrongAt, truth: values[wrongAt] };
  }

  // 兜底：一条最简的三步加减（正常生成不会走到这里）
  const lines: EqLine[] = [
    { text: '30 + 20 = 50', value: 50 },
    { text: '50 − 15 = 45', value: 45 },
    { text: '45 + 10 = 55', value: 55 },
  ];
  return { lines, wrongIndex: 1, truth: 35 };
}

/** 正确链：任何一步越界就返回 null，让调用方换一组数。 */
function chainValuesSafe(start: number, ops: EqOp[], nums: number[], cap: number): number[] | null {
  const out: number[] = [];
  let prev = start;
  for (let i = 0; i < ops.length; i += 1) {
    prev = nextValue(ops[i], prev, nums[i]);
    if (prev < 0 || prev > cap) return null;
    out.push(prev);
  }
  return out;
}

export function buildEqRun(seed: number, level?: number): EqCase[] {
  const lv = normalizeEqLevel(level);
  const cfg = EQ_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const list: EqCase[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < cfg.cases; i += 1) {
    let made = makeOneCase(rng, cfg, lv);
    let guard = 0;
    while (seen.has(made.lines.map((l) => l.text).join('|')) && guard < 30) {
      made = makeOneCase(rng, cfg, lv);
      guard += 1;
    }
    seen.add(made.lines.map((l) => l.text).join('|'));
    list.push({
      id: i + 1,
      lines: made.lines,
      wrongIndex: made.wrongIndex,
      truth: made.truth,
      orderLine: eqOrderLine(i + 1),
    });
  }
  return list;
}
