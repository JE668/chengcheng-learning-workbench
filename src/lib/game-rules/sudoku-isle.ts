/**
 * 数独小岛（sudoku-isle）—— GA 类型模板 logic-puzzle 的学习化改造。
 *
 * 为什么不是「再做一个选择题」：数独是唯一一类「每一步都改变后面所有可能性」的题型，
 * 孩子填错一格，整盘就走不下去 —— 这正是 Game-Anything 说的「每个选择立即影响结果」。
 *
 * 规则层只做四件事：按种子生成一盘**有唯一解**的数独、给出提示格、给出空格清单、
 * 按（行, 列）判断落子是否落在唯一解上。没有 DOM、没有 Math.random、没有 Date。
 * 服务端用同一份函数重放作答流水（见 game-verify.verifySudokuIsle）。
 */
import { makeRng } from '@/lib/ga-engine';

export type SudokuRng = ReturnType<typeof makeRng>;

export interface SudokuCell {
  row: number;
  col: number;
}

export interface SudokuPuzzle {
  /** 4（2×2 宫）或 6（2×3 宫） */
  size: number;
  boxRows: number;
  boxCols: number;
  /** 唯一解，扁平存放：index = row * size + col，值 1..size */
  solution: number[];
  /** 开局给孩子的提示格，0 = 空格 */
  given: number[];
  /** 需要孩子填的格子（按行优先排序，服务端重放也用这个顺序做合法性判断） */
  blanks: SudokuCell[];
  /** 点单台词：只说规则，不泄露解 */
  orderLine: string;
}

export interface SudokuLevel {
  name: string;
  title: string;
  tag: string;
  size: number;
  boxRows: number;
  boxCols: number;
  /** 提示格数量 */
  givens: number;
  /** 允许填错几次 */
  mistakes: number;
}

export const SUDOKU_LEVELS: SudokuLevel[] = [
  {
    name: '学徒',
    title: '浅滩',
    tag: '4×4 · 8 格提示',
    size: 4,
    boxRows: 2,
    boxCols: 2,
    givens: 8,
    mistakes: 3,
  },
  {
    name: '伙计',
    title: '礁石',
    tag: '4×4 · 6 格提示',
    size: 4,
    boxRows: 2,
    boxCols: 2,
    givens: 6,
    mistakes: 3,
  },
  {
    name: '店长',
    title: '深水',
    tag: '6×6 · 18 格提示',
    size: 6,
    boxRows: 2,
    boxCols: 3,
    givens: 18,
    mistakes: 3,
  },
];

export const SUDOKU_BASE_SCORE = 12;
export const SUDOKU_STREAK_BONUS = 2;
export const SUDOKU_PERFECT_BONUS = 8;
export const SUDOKU_WIN_MISTAKE_BONUS = 10;

export function normalizeSudokuLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function sudokuConfig(level?: number): SudokuLevel {
  return SUDOKU_LEVELS[normalizeSudokuLevel(level) - 1];
}

export function sudokuIndex(size: number, row: number, col: number): number {
  return row * size + col;
}

/** 宫号：同一个宫里的格子宫号相同（组件用它做同行同列同宫高亮）。 */
export function sudokuBox(p: SudokuPuzzle, row: number, col: number): number {
  const br = Math.floor(row / p.boxRows);
  const bc = Math.floor(col / p.boxCols);
  return br * (p.size / p.boxCols) + bc;
}

/** 标准数独模式：保证每个宫、每行、每列都恰好出现 1..size 一次。 */
function basePattern(size: number, boxRows: number, boxCols: number, r: number, c: number): number {
  return (boxCols * (r % boxRows) + Math.floor(r / boxRows) + c) % size;
}

/** 宫行（band）内打乱 + 宫行之间打乱，保持数独结构。 */
function shuffleBands(rng: SudokuRng, size: number, boxSize: number): number[] {
  const bands = size / boxSize;
  const bandOrder = rng.shuffle(Array.from({ length: bands }, (_, i) => i));
  const out: number[] = [];
  for (const band of bandOrder) {
    const inside = rng.shuffle(Array.from({ length: boxSize }, (_, i) => i));
    for (const k of inside) out.push(band * boxSize + k);
  }
  return out;
}

/** 从标准模式 + 行/列/符号三重置换生成一个完整解。 */
function buildSolution(rng: SudokuRng, size: number, boxRows: number, boxCols: number): number[] {
  const rows = shuffleBands(rng, size, boxRows);
  const cols = shuffleBands(rng, size, boxCols);
  const symbols = rng.shuffle(Array.from({ length: size }, (_, i) => i + 1));
  const out: number[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      out.push(symbols[basePattern(size, boxRows, boxCols, rows[r], cols[c])]);
    }
  }
  return out;
}

/** 某个值能不能放进 (row, col)：行、列、宫都不冲突。 */
function canPlace(
  grid: number[],
  size: number,
  boxRows: number,
  boxCols: number,
  row: number,
  col: number,
  value: number
): boolean {
  for (let i = 0; i < size; i++) {
    if (grid[row * size + i] === value) return false;
    if (grid[i * size + col] === value) return false;
  }
  const r0 = Math.floor(row / boxRows) * boxRows;
  const c0 = Math.floor(col / boxCols) * boxCols;
  for (let r = r0; r < r0 + boxRows; r++) {
    for (let c = c0; c < c0 + boxCols; c++) {
      if (grid[r * size + c] === value) return false;
    }
  }
  return true;
}

/** 数解：最多数到 limit（=2 就够了，判断唯一解用）。nodes 预算防止挖洞时卡死。 */
function countSolutions(
  grid: number[],
  size: number,
  boxRows: number,
  boxCols: number,
  limit: number,
  budget: { nodes: number }
): number {
  let best = -1;
  let bestCandidates: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (grid[i] !== 0) continue;
    const row = Math.floor(i / size);
    const col = i % size;
    const candidates: number[] = [];
    for (let v = 1; v <= size; v++) {
      if (canPlace(grid, size, boxRows, boxCols, row, col, v)) candidates.push(v);
    }
    if (candidates.length === 0) return 0;
    if (best === -1 || candidates.length < bestCandidates.length) {
      best = i;
      bestCandidates = candidates;
    }
    if (candidates.length === 1) break;
  }
  if (best === -1) return 1;
  if (budget.nodes-- <= 0) return 0;
  let found = 0;
  for (const v of bestCandidates) {
    grid[best] = v;
    found += countSolutions(grid, size, boxRows, boxCols, limit - found, budget);
    grid[best] = 0;
    if (found >= limit) break;
  }
  return found;
}

/** 按随机顺序挖洞：只有挖掉之后仍然唯一解，才真的挖掉。 */
function carveHoles(
  rng: SudokuRng,
  solution: number[],
  size: number,
  boxRows: number,
  boxCols: number,
  givens: number
): number[] {
  const grid = [...solution];
  const target = size * size - givens;
  const order = rng.shuffle(Array.from({ length: size * size }, (_, i) => i));
  const budget = { nodes: 200000 };
  let holes = 0;
  for (const idx of order) {
    if (holes >= target) break;
    const keep = grid[idx];
    grid[idx] = 0;
    const before = { nodes: budget.nodes };
    const n = countSolutions([...grid], size, boxRows, boxCols, 2, budget);
    if (n === 1) {
      holes += 1;
    } else {
      grid[idx] = keep;
      budget.nodes = before.nodes;
    }
  }
  return grid;
}

export function sudokuOrderLine(size: number): string {
  return '海浪把这座岛的方格冲乱了：把 1–' + size + ' 填满，每一行、每一列、每一宫都不能重复。';
}

/** 按种子生成一盘有唯一解的 4×4 / 6×6 数独。 */
export function buildSudokuPuzzle(seed: number, level?: number): SudokuPuzzle {
  const cfg = sudokuConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  const solution = buildSolution(rng, cfg.size, cfg.boxRows, cfg.boxCols);
  const given = carveHoles(rng, solution, cfg.size, cfg.boxRows, cfg.boxCols, cfg.givens);
  const blanks: SudokuCell[] = [];
  for (let r = 0; r < cfg.size; r++) {
    for (let c = 0; c < cfg.size; c++) {
      if (given[r * cfg.size + c] === 0) blanks.push({ row: r, col: c });
    }
  }
  return {
    size: cfg.size,
    boxRows: cfg.boxRows,
    boxCols: cfg.boxCols,
    solution,
    given,
    blanks,
    orderLine: sudokuOrderLine(cfg.size),
  };
}

/** 数这一盘一共有几个解（1 = 唯一解）。挖洞与测试共用，保证「有唯一解」这件事可自证。 */
export function countSudokuSolutions(p: SudokuPuzzle, limit = 2): number {
  return countSolutions([...p.given], p.size, p.boxRows, p.boxCols, limit, { nodes: 500000 });
}
