import { describe, expect, it } from 'vitest';
import {
  at,
  initialBoard,
  isCheckmate,
  isInCheck,
  kingsFacing,
  legalMoves,
  moveKey,
  parseBoard,
  pieceMoves,
  playMove,
} from './board';

const keys = (rows: string[], r: number, c: number) =>
  pieceMoves(parseBoard(rows), { r, c }).map((m) => m.to.r + ',' + m.to.c);

describe('xiangqi board', () => {
  it('开局摆法：红方在下（r=9），帅在九宫中心', () => {
    const b = initialBoard();
    expect(at(b, { r: 9, c: 4 })).toEqual({ side: 'red', type: 'K' });
    expect(at(b, { r: 0, c: 4 })).toEqual({ side: 'black', type: 'K' });
    expect(at(b, { r: 9, c: 0 })).toEqual({ side: 'red', type: 'R' });
    expect(at(b, { r: 3, c: 0 })).toEqual({ side: 'black', type: 'P' });
    expect(at(b, { r: 5, c: 0 })).toBeNull();
  });

  it('盘面行列数写错会立刻抛错', () => {
    expect(() => parseBoard(['RNBAKABNR'])).toThrow();
    expect(() =>
      parseBoard([
        'RNBAKABN',
        '.........',
        '.........',
        '.........',
        '.........',
        '.........',
        '.........',
        '.........',
        '.........',
        '........,',
      ])
    ).toThrow();
  });

  it('车只能沿直线走，被自己的兵挡住就走不过去', () => {
    expect(
      keys(
        [
          '....k....',
          '.........',
          '.........',
          '.........',
          '.........',
          '.........',
          'P........',
          '.........',
          '.........',
          'R...K....',
        ],
        9,
        0
      ).sort()
    ).toEqual(['7,0', '8,0', '9,1', '9,2', '9,3']);
  });

  it('马腿被占住的三个方向都走不了', () => {
    // 兵在 (4,4)：马从 (5,4) 往上的两个方向被蹩，往下的两个方向还能走
    expect(
      keys(
        [
          '....k....',
          '.........',
          '.........',
          '.........',
          '....P....',
          '....N....',
          '.........',
          '.........',
          '.........',
          '.....K...',
        ],
        5,
        4
      ).sort()
    ).toEqual(['4,2', '4,6', '6,2', '6,6', '7,3', '7,5']);
  });

  it('炮吃子必须隔一个炮架，没有炮架就吃不了', () => {
    const withScreen = [
      '....k....',
      '.........',
      '.........',
      '....r....',
      '.........',
      '....P....',
      '.........',
      '....C....',
      '.........',
      '.....K...',
    ];
    const noScreen = [
      '....k....',
      '.........',
      '.........',
      '....r....',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '....C.K..',
    ];
    expect(keys(withScreen, 7, 4)).toContain('3,4');
    expect(keys(noScreen, 9, 4)).not.toContain('3,4');
  });

  it('兵过河才能横走，没过河只能向前', () => {
    const board = [
      '....k....',
      '.........',
      '.........',
      '.........',
      '..P......',
      '.........',
      '......P..',
      '.........',
      '.........',
      '.....K...',
    ];
    expect(keys(board, 4, 2).sort()).toEqual(['3,2', '4,1', '4,3']);
    expect(keys(board, 6, 6)).toEqual(['5,6']);
  });

  it('将帅照面的那一手被禁止', () => {
    const board = parseBoard([
      '....k....',
      '.........',
      '.........',
      '.........',
      '.........',
      '....R....',
      '.........',
      '.........',
      '.........',
      '....K....',
    ]);
    expect(kingsFacing(board)).toBe(false);
    const moves = legalMoves(board, { r: 5, c: 4 }).map((m) => m.to.c);
    expect(moves.every((c) => c === 4)).toBe(true);
  });

  it('不能把将吃掉：直接对着将的那一格不是合法落点', () => {
    const board = parseBoard([
      '....k....',
      '.........',
      '.........',
      '.........',
      'R...k....',
      '.........',
      '.........',
      '.........',
      '.........',
      '....K....',
    ]);
    const moves = legalMoves(board, { r: 4, c: 0 }).map(moveKey);
    expect(moves).not.toContain('4,0-4,4');
    expect(pieceMoves(board, { r: 4, c: 0 }).map(moveKey)).toContain('4,0-4,4');
  });

  it('将军与将死判定', () => {
    const board = parseBoard([
      '....k....',
      '...P.P...',
      'R........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '....K....',
    ]);
    expect(isInCheck(board, 'black')).toBe(false);
    const after = playMove(board, { from: { r: 2, c: 0 }, to: { r: 2, c: 4 } }).board;
    expect(isInCheck(after, 'black')).toBe(true);
    expect(isCheckmate(after, 'black')).toBe(true);
  });
});
