import { describe, expect, it } from 'vitest';
import {
  allLegalMoves,
  applyMove,
  isCheckmate,
  isInCheck,
  moveKey,
  parseBoard,
  type Board,
  type Side,
} from './board';
import { bestMove, evaluateRed } from './engine';
import { mateInOne } from './solver';

const R = '.........';

/** 双方都交给引擎，一路下到有一方走不动为止。 */
function selfPlay(rows: string[], depth = 3, maxPlies = 60) {
  let board: Board = parseBoard(rows);
  let side: Side = 'red';
  const plies: string[] = [];
  for (let i = 0; i < maxPlies; i += 1) {
    const m = bestMove(board, side, depth);
    if (!m) return { loser: side, board, plies };
    plies.push(moveKey(m));
    board = applyMove(board, m);
    side = side === 'red' ? 'black' : 'red';
  }
  return { loser: null, board, plies };
}

describe('象棋引擎', () => {
  it('同一局面永远走同一步（孩子重来时对面不会换招）', () => {
    const b = parseBoard([R, R, '...k.....', R, R, R, R, R, R, 'R....K...']);
    const a = bestMove(b, 'red', 3);
    const c = bestMove(b, 'red', 3);
    expect(a).not.toBeNull();
    expect(moveKey(a!)).toBe(moveKey(c!));
  });

  it('走出来的每一步都合法，不会送将', () => {
    let board = parseBoard([R, R, '...k.....', R, R, R, R, R, R, 'R....K...']);
    let side: Side = 'red';
    for (let i = 0; i < 12; i += 1) {
      const legal = allLegalMoves(board, side);
      const m = bestMove(board, side, 3);
      if (!m) break;
      expect(legal.some((x) => moveKey(x) === moveKey(m))).toBe(true);
      board = applyMove(board, m);
      side = side === 'red' ? 'black' : 'red';
      expect(isInCheck(board, side === 'red' ? 'black' : 'red')).toBe(false);
    }
  });

  it('无棋可走时返回 null', () => {
    // 黑将贴角，被红车卡住底线：黑方一步都走不了
    const b = parseBoard([R, R, R, R, R, R, R, R, 'R...K....', '....k....']);
    expect(bestMove(b, 'black', 3)).toBeNull();
  });

  it('有一步杀时会选那步杀', () => {
    // 帅在五路封住中路，车下去就是杀：车贴着将的那一路走，将没地方躲
    const start = parseBoard([R, R, '...k.....', R, R, R, R, R, R, 'R...K....']);
    const mates = mateInOne(start);
    expect(mates.length).toBeGreaterThan(0);
    const m = bestMove(start, 'red', 3)!;
    expect(isCheckmate(applyMove(start, m), 'black')).toBe(true);
  });

  it('单车能把孤将将死', () => {
    const { loser, board } = selfPlay([R, R, '...k.....', R, R, R, R, R, R, 'R....K...']);
    expect(loser).toBe('black');
    expect(isCheckmate(board, 'black')).toBe(true);
  });

  it('评分站在红方：多一个车分更高', () => {
    const few = parseBoard([R, R, '...k.....', R, R, R, R, R, R, 'R....K...']);
    const more = parseBoard([R, R, '...k.....', R, R, R, R, R, R, 'RR...K...']);
    expect(evaluateRed(more)).toBeGreaterThan(evaluateRed(few));
  });
});
