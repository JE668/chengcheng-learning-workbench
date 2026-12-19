import { describe, expect, it } from 'vitest';
import {
  XIANGQI_DAILY_BASE,
  XIANGQI_DAILY_HINT_COST,
  XIANGQI_DAILY_MIN,
  XIANGQI_DAILY_REVEAL_COST,
  puzzleForSeed,
  puzzleIndexFor,
  replayDailyPuzzle,
  scoreDailyPuzzle,
} from './xiangqi-daily';
import { PUZZLES } from '@/lib/xiangqi/lessons';
import { applyMove, isCheckmate, parseBoard } from '@/lib/xiangqi/board';
import { blackReply } from '@/lib/xiangqi/puzzle-session';
import { findMate, mateInOne } from '@/lib/xiangqi/solver';

/** 按客户端真实流程走一遍：每步挑第一手杀着，黑方应一手，直到绝杀。 */
function plan(seed: number): unknown[][] {
  const puzzle = puzzleForSeed(seed);
  let board = parseBoard(puzzle.board);
  const actions: unknown[][] = [];
  for (let guard = 0; guard < 6; guard += 1) {
    const mate = mateInOne(board);
    const move = mate.length > 0 ? mate[0] : findMate(board, puzzle.depth)?.[0];
    if (!move) throw new Error(puzzle.id + ' 这一步应该有杀着');
    actions.push(['move', move.from.r, move.from.c, move.to.r, move.to.c]);
    board = applyMove(board, move);
    if (isCheckmate(board, 'black')) break;
    const reply = blackReply(board);
    expect(reply, puzzle.id + ' 黑方应该有应手').toBeTruthy();
    board = applyMove(board, reply!);
  }
  return actions;
}

describe('xiangqi-daily 规则层', () => {
  it('种子决定题号，跨天换题但同一天稳定', () => {
    const first = puzzleIndexFor(20261219);
    expect(puzzleIndexFor(20261219)).toBe(first);
    expect(puzzleForSeed(20261219).id).toBe(PUZZLES[first].id);
    expect(puzzleIndexFor(20261219 + PUZZLES.length)).toBe(first);
    const indexes = new Set<number>();
    for (let seed = 0; seed < PUZZLES.length * 3; seed += 1) indexes.add(puzzleIndexFor(seed));
    expect(indexes.size).toBe(PUZZLES.length);
    expect(puzzleIndexFor(Number.NaN)).toBe(0);
  });

  it('分数只跟提示与看答案有关，解出来才有分', () => {
    expect(scoreDailyPuzzle({ solved: false, hints: 0, reveals: 0 })).toBe(0);
    expect(scoreDailyPuzzle({ solved: true, hints: 0, reveals: 0 })).toBe(XIANGQI_DAILY_BASE);
    expect(scoreDailyPuzzle({ solved: true, hints: 1, reveals: 0 })).toBe(
      XIANGQI_DAILY_BASE - XIANGQI_DAILY_HINT_COST
    );
    expect(scoreDailyPuzzle({ solved: true, hints: 0, reveals: 1 })).toBe(
      XIANGQI_DAILY_BASE - XIANGQI_DAILY_REVEAL_COST
    );
    expect(scoreDailyPuzzle({ solved: true, hints: 3, reveals: 1 })).toBe(XIANGQI_DAILY_MIN);
  });

  it('重放一步杀：走对一步就解出，不扣分', () => {
    const seed = puzzleIndexFor(0) + PUZZLES.length * 5;
    const actions = plan(seed);
    expect(actions).toHaveLength(1);
    const replay = replayDailyPuzzle(seed, actions);
    expect(replay).not.toBeNull();
    expect(replay!.solved).toBe(true);
    expect(replay!.wrong).toBe(0);
    expect(replay!.score).toBe(XIANGQI_DAILY_BASE);
    expect(replay!.lines).toHaveLength(1);
    expect(isCheckmate(replay!.board, 'black')).toBe(true);
  });

  it('重放两步杀：红方两手都记下来，中间自动补上黑方应手', () => {
    const index = PUZZLES.findIndex((p) => p.depth === 2);
    expect(index).toBeGreaterThanOrEqual(0);
    const actions = plan(index);
    expect(actions).toHaveLength(2);
    const replay = replayDailyPuzzle(index, actions);
    expect(replay!.solved).toBe(true);
    expect(replay!.lines).toHaveLength(3);
    expect(replay!.score).toBe(XIANGQI_DAILY_BASE);
  });

  it('走错一步不扣分也不改盘面，照样能接着解', () => {
    const seed = puzzleIndexFor(0);
    const wrong: unknown[][] = [['move', 9, 3, 9, 4]];
    const replay = replayDailyPuzzle(seed, wrong.concat(plan(seed)));
    expect(replay!.wrong).toBe(1);
    expect(replay!.solved).toBe(true);
    expect(replay!.score).toBe(XIANGQI_DAILY_BASE);
  });

  it('提示与看答案各扣各的', () => {
    const seed = puzzleIndexFor(0);
    const actions: unknown[][] = [['hint'], ['hint'], ['reveal']];
    const replay = replayDailyPuzzle(seed, actions.concat(plan(seed)));
    expect(replay!.hints).toBe(2);
    expect(replay!.reveals).toBe(1);
    expect(replay!.score).toBe(
      Math.max(
        XIANGQI_DAILY_MIN,
        XIANGQI_DAILY_BASE - 2 * XIANGQI_DAILY_HINT_COST - XIANGQI_DAILY_REVEAL_COST
      )
    );
  });

  it('流水不合法时整局判无效', () => {
    const seed = puzzleIndexFor(0);
    const good = plan(seed);
    const bad: unknown[][] = [
      ['lick'],
      ['move', 0, 0],
      ['move', 1, 2, 3],
      ['move', '1', 2, 3, 4],
      ['move', 10, 2, 3, 4],
      ['move', 1, 9, 3, 4],
      ['move', 1.5, 2, 3, 4],
      [['hint']],
    ];
    for (const item of bad)
      expect(replayDailyPuzzle(seed, [item]), JSON.stringify(item)).toBeNull();
    expect(replayDailyPuzzle(seed, good.concat(good))).toBeNull();
    expect(replayDailyPuzzle(seed, [['hint'], ['hint'], ['hint'], ['hint']])).toBeNull();
    expect(replayDailyPuzzle(seed, [['reveal'], ['reveal']])).toBeNull();
    expect(replayDailyPuzzle(seed, 'nope' as unknown as unknown[])).toBeNull();
  });

  it('没走完也算一局，只是 0 分', () => {
    const replay = replayDailyPuzzle(puzzleIndexFor(3), []);
    expect(replay!.solved).toBe(false);
    expect(replay!.score).toBe(0);
    expect(replay!.lines).toEqual([]);
  });
});
