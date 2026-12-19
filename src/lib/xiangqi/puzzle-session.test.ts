import { describe, expect, it } from 'vitest';
import { applyMove, parseBoard, type Board, type Move } from './board';
import { PUZZLES } from './lessons';
import { blackReply, firstMate, judgeRedMove, reasonText } from './puzzle-session';

const puzzleBoard = (id: string): Board =>
  parseBoard((PUZZLES.find((p) => p.id === id) ?? PUZZLES[0]).board);

const mv = (fr: number, fc: number, tr: number, tc: number): Move => ({
  from: { r: fr, c: fc },
  to: { r: tr, c: tc },
});

describe('xiangqi puzzle session', () => {
  it('一步杀：车平中路就是杀', () => {
    const b = puzzleBoard('che-bing');
    const res = judgeRedMove(b, mv(2, 0, 2, 4), 1);
    expect(res).toEqual({ ok: true, solved: true });
  });

  it('一步杀：车走到底线不算杀', () => {
    const b = puzzleBoard('che-bing');
    const res = judgeRedMove(b, mv(2, 0, 2, 8), 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('not-mate');
  });

  it('两步杀：第一手逼位算对但还没解出，黑方应手后还留着一手杀', () => {
    const b = puzzleBoard('tie-men-shuan');
    const res = judgeRedMove(b, mv(1, 0, 1, 5), 2);
    expect(res).toEqual({ ok: true, solved: false });
    const afterRed = applyMove(b, mv(1, 0, 1, 5));
    const reply = blackReply(afterRed);
    expect(reply).not.toBeNull();
    expect(firstMate(applyMove(afterRed, reply as Move))).not.toBeNull();
  });

  it('两步杀：让将还能溜走的一手判错', () => {
    const b = puzzleBoard('tie-men-shuan');
    const res = judgeRedMove(b, mv(1, 0, 2, 0), 2);
    expect(res).toEqual({ ok: false, solved: false, reason: 'escapable' });
  });

  it('走黑子/走不到的格子一律按非法处理', () => {
    const b = puzzleBoard('che-bing');
    expect(judgeRedMove(b, mv(0, 4, 1, 4), 1).reason).toBe('illegal');
    expect(judgeRedMove(b, mv(2, 0, 2, 0), 1).reason).toBe('illegal');
  });

  it('黑方应手是确定的：同一局面两次给同一手', () => {
    const b = puzzleBoard('shuang-che');
    const afterRed = applyMove(b, mv(2, 0, 2, 4));
    expect(blackReply(afterRed)).toEqual(blackReply(afterRed));
  });

  it('提示文案按原因区分', () => {
    expect(reasonText('illegal')).toContain('走不了');
    expect(reasonText('not-mate')).toContain('躲');
    expect(reasonText('escapable')).toContain('溜走');
  });
});
