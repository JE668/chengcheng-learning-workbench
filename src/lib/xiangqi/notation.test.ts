import { describe, expect, it } from 'vitest';
import { applyMove, initialBoard, parseBoard } from './board';
import { describeMove, fileNumber, fileText, moveToNotation, notationList } from './notation';

describe('xiangqi 记谱', () => {
  it('红方一路在屏幕最右，黑方一路在最左', () => {
    expect(fileNumber('red', 8)).toBe(1);
    expect(fileNumber('red', 0)).toBe(9);
    expect(fileNumber('black', 0)).toBe(1);
    expect(fileNumber('black', 8)).toBe(9);
    expect(fileText('red', 4)).toBe('五');
    expect(fileText('black', 4)).toBe('5');
  });

  it('开局的常见着法写法', () => {
    const b = initialBoard();
    expect(moveToNotation(b, { from: { r: 7, c: 7 }, to: { r: 7, c: 4 } })).toBe('炮二平五');
    expect(moveToNotation(b, { from: { r: 9, c: 7 }, to: { r: 7, c: 6 } })).toBe('马二进三');
    expect(moveToNotation(b, { from: { r: 9, c: 8 }, to: { r: 9, c: 7 } })).toBe('车一平二');
    expect(moveToNotation(b, { from: { r: 3, c: 6 }, to: { r: 4, c: 6 } })).toBe('卒7进1');
    expect(moveToNotation(b, { from: { r: 0, c: 7 }, to: { r: 2, c: 6 } })).toBe('马8进7');
  });

  it('同一路两个同种棋子用前/后代替路数', () => {
    const b = parseBoard([
      '....k....',
      '.........',
      '.........',
      '.........',
      '.........',
      'R........',
      '.........',
      'R........',
      '.........',
      '....K....',
    ]);
    expect(moveToNotation(b, { from: { r: 5, c: 0 }, to: { r: 5, c: 2 } })).toBe('前车平七');
    expect(moveToNotation(b, { from: { r: 7, c: 0 }, to: { r: 7, c: 2 } })).toBe('后车平七');
  });

  it('马相仕记落点路数，车炮兵记格数', () => {
    const b = parseBoard([
      '....k....',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.N...K...',
    ]);
    expect(moveToNotation(b, { from: { r: 9, c: 1 }, to: { r: 7, c: 2 } })).toBe('马八进七');
    const r = parseBoard([
      '....k....',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      'R....K...',
    ]);
    expect(moveToNotation(r, { from: { r: 9, c: 0 }, to: { r: 6, c: 0 } })).toBe('车九进三');
    expect(moveToNotation(r, { from: { r: 9, c: 0 }, to: { r: 9, c: 4 } })).toBe('车九平五');
  });

  it('读谱提示说明这枚子在哪一路、走到哪', () => {
    const b = initialBoard();
    expect(describeMove(b, { from: { r: 7, c: 7 }, to: { r: 7, c: 4 } })).toBe(
      '炮 在 二 路，平移到 五 路'
    );
  });

  it('一串着法能按顺序记下来', () => {
    const b = initialBoard();
    const moves = [
      { from: { r: 7, c: 7 }, to: { r: 7, c: 4 } },
      { from: { r: 0, c: 7 }, to: { r: 2, c: 6 } },
    ];
    expect(notationList(b, moves, applyMove)).toEqual(['炮二平五', '马8进7']);
  });
});
