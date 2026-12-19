/**
 * 🀄 象棋每日一题（/games/xiangqi-daily）的规则层。
 *
 * 与其它 GA 游戏的规则层同一口径：纯函数、不碰 React / DOM。
 * 客户端用它算「今天这道题 + 这一局能拿几分」，服务端用同一份函数重放
 * 客户端交上来的走法流水（src/lib/game-verify.ts 的 verifyXiangqiDaily）。
 *
 * 三条设计口径：
 *  1. **题目由种子决定**（seed % PUZZLES.length）：种子由服务端发，所以同一局
 *     两端看到的是同一道题；每天领新种子就换一道题，一天只入账一次。
 *  2. **答错不扣分**：象棋题本来就要试，走错了盘面不动、分数不变，只有「用提示 /
 *     看答案」才扣分——不然孩子不敢下手。
 *  3. **看答案也有保底分，但远低于自己想出来**：保证「先想」永远更划算，
 *     同时不让孩子卡死在一道题上。
 */
import { applyMove, parseBoard, type Board } from '@/lib/xiangqi/board';
import { PUZZLES, type Puzzle } from '@/lib/xiangqi/lessons';
import { moveToNotation } from '@/lib/xiangqi/notation';
import { blackReply, judgeRedMove } from '@/lib/xiangqi/puzzle-session';

/** 自己想出来的满分 */
export const XIANGQI_DAILY_BASE = 30;
/** 开一次提示扣多少分 */
export const XIANGQI_DAILY_HINT_COST = 8;
/** 看一次答案扣多少分 */
export const XIANGQI_DAILY_REVEAL_COST = 20;
/** 解出来至少给多少分（看答案 + 提示用满也不会归零） */
export const XIANGQI_DAILY_MIN = 6;
/** 一局最多开几次提示（超出的流水判无效） */
export const XIANGQI_DAILY_MAX_HINTS = 3;

/** 种子 → 题号。种子是 uint32，取模保证落在题表里。 */
export function puzzleIndexFor(seed: number): number {
  if (!Number.isFinite(seed)) return 0;
  const n = Math.floor(Math.abs(seed)) % PUZZLES.length;
  return n >= 0 ? n : 0;
}

/** 种子 → 今天这道题 */
export function puzzleForSeed(seed: number): Puzzle {
  return PUZZLES[puzzleIndexFor(seed)];
}

/** 一局的分数：解出才有分，提示与看答案按次扣。 */
export function scoreDailyPuzzle(input: {
  solved: boolean;
  hints: number;
  reveals: number;
}): number {
  if (!input.solved) return 0;
  const penalty = input.hints * XIANGQI_DAILY_HINT_COST + input.reveals * XIANGQI_DAILY_REVEAL_COST;
  return Math.max(XIANGQI_DAILY_MIN, XIANGQI_DAILY_BASE - penalty);
}

/** 重放结果（服务端只取 solved/hints/reveals/score，客户端只取过程） */
export interface DailyReplay {
  puzzle: Puzzle;
  solved: boolean;
  hints: number;
  reveals: number;
  /** 走错了几手（不扣分，只用于复盘） */
  wrong: number;
  lines: string[];
  board: Board;
  score: number;
}

function intAt(raw: unknown): number | null {
  return Number.isInteger(raw) ? (raw as number) : null;
}

/**
 * 用「种子 + 走法流水」重放一局：客户端与服务端共用这一份实现。
 *
 * 流水里的三种事件：
 *  · ['hint']            —— 开一次提示
 *  · ['reveal']          —— 看一次答案
 *  · ['move', fr, fc, tr, tc] —— 走一手（起点行列 + 落点行列）
 *
 * 返回 null 表示流水不合法（未知事件、越界、解出后还继续走、提示开太多次…），
 * 服务端据此判整局无效。
 */
export function replayDailyPuzzle(seed: number, actions: unknown[]): DailyReplay | null {
  const puzzle = puzzleForSeed(seed);
  let board = parseBoard(puzzle.board);
  const lines: string[] = [];
  let solved = false;
  let hints = 0;
  let reveals = 0;
  let wrong = 0;
  for (const raw of actions) {
    if (!Array.isArray(raw)) return null;
    const kind = raw[0];
    if (kind === 'hint') {
      hints += 1;
      if (hints > XIANGQI_DAILY_MAX_HINTS) return null;
      continue;
    }
    if (kind === 'reveal') {
      reveals += 1;
      if (reveals > 1) return null;
      continue;
    }
    if (kind !== 'move' || raw.length !== 5) return null;
    const fr = intAt(raw[1]);
    const fc = intAt(raw[2]);
    const tr = intAt(raw[3]);
    const tc = intAt(raw[4]);
    if (fr === null || fc === null || tr === null || tc === null) return null;
    if (fr < 0 || fr > 9 || tr < 0 || tr > 9) return null;
    if (fc < 0 || fc > 8 || tc < 0 || tc > 8) return null;
    // 解出之后再交走法：说明客户端在补流水，整局判无效（防止刷分）
    if (solved) return null;
    const move = { from: { r: fr, c: fc }, to: { r: tr, c: tc } };
    const res = judgeRedMove(board, move, puzzle.depth);
    if (!res.ok) {
      wrong += 1;
      continue;
    }
    lines.push(moveToNotation(board, move));
    board = applyMove(board, move);
    if (res.solved) {
      solved = true;
      continue;
    }
    const reply = blackReply(board);
    if (!reply) return null;
    lines.push(moveToNotation(board, reply));
    board = applyMove(board, reply);
  }
  return {
    puzzle,
    solved,
    hints,
    reveals,
    wrong,
    lines,
    board,
    score: scoreDailyPuzzle({ solved, hints, reveals }),
  };
}
