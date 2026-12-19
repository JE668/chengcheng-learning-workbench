import { describe, expect, it } from 'vitest';
import { applyMove, initialBoard, isCheckmate, parseBoard } from './board';
import { moveToNotation } from './notation';
import { findMate, mateInOne } from './solver';
import { PUZZLES } from './lessons';

const boardOf = (id: string) => parseBoard((PUZZLES.find((p) => p.id === id) ?? PUZZLES[0]).board);

describe('xiangqi solver', () => {
  it('一步杀能找出全部杀着', () => {
    const b = boardOf('che-bing');
    const mates = mateInOne(b);
    expect(mates.map((m) => moveToNotation(b, m))).toEqual(['车九平五']);
    const after = applyMove(b, mates[0]);
    expect(isCheckmate(after, 'black')).toBe(true);
  });

  it('两步杀按「红一步 + 黑一步 + 红一步」给出完整杀着', () => {
    const b = boardOf('shuang-che');
    const line = findMate(b, 2);
    expect(line).not.toBeNull();
    const moves = line ?? [];
    let cur = b;
    const text = moves.map((m) => {
      const s = moveToNotation(cur, m);
      cur = applyMove(cur, m);
      return s;
    });
    expect(text).toHaveLength(3);
    expect(text[0]).toBe('车九平五');
    expect(text[2]).toMatch(/^车/);
    expect(isCheckmate(cur, 'black')).toBe(true);
  });

  it('每道两步杀走完都是真正的将死，而不是困毙', () => {
    for (const p of PUZZLES.filter((x) => x.depth === 2)) {
      const b = parseBoard(p.board);
      const line = findMate(b, p.depth);
      expect(line, p.id).not.toBeNull();
      let cur = b;
      for (const m of line ?? []) cur = applyMove(cur, m);
      expect(isCheckmate(cur, 'black'), p.id).toBe(true);
    }
  });

  it('开局盘面两步内没有杀', () => {
    expect(findMate(initialBoard(), 1)).toBeNull();
    expect(findMate(initialBoard(), 2)).toBeNull();
  });

  it('一步杀盘的 findMate(b,1) 落在 mateInOne 里', () => {
    for (const p of PUZZLES.filter((x) => x.depth === 1)) {
      const b = parseBoard(p.board);
      const first = findMate(b, 1);
      expect(first, p.id).not.toBeNull();
      expect(mateInOne(b), p.id).toContainEqual((first ?? [])[0]);
    }
  });
});
