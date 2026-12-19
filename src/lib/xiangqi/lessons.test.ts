import { describe, expect, it } from 'vitest';
import {
  at,
  inBoard,
  isCheckmate,
  isInCheck,
  kingsFacing,
  legalMoves,
  moveKey,
  parseBoard,
  applyMove,
} from './board';
import { moveToNotation } from './notation';
import { findMate } from './solver';
import { LESSONS, PUZZLES, UNITS, lessonById, lessonsOf, puzzleById } from './lessons';

describe('xiangqi 课程数据', () => {
  it('五个单元都有课，且课的单元键都合法', () => {
    const keys = UNITS.map((u) => u.key);
    expect(keys).toEqual(['basics', 'notation', 'opening', 'tactics', 'mate']);
    for (const u of UNITS) {
      expect(lessonsOf(u.key).length).toBeGreaterThan(0);
    }
    const total = UNITS.reduce((n, u) => n + lessonsOf(u.key).length, 0);
    expect(total).toBe(LESSONS.length);
  });

  it('课 id 与题 id 都不重复，查找函数能取回', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
    for (const l of LESSONS) {
      expect(lessonById(l.id)).toBe(l);
    }
    for (const p of PUZZLES) {
      expect(puzzleById(p.id)).toBe(p);
    }
  });

  it('每课的盘面能解析、focus 在棋盘内、步骤都能走', () => {
    for (const lesson of LESSONS) {
      let board = parseBoard(lesson.board);
      if (lesson.focus) {
        expect(inBoard(lesson.focus.r, lesson.focus.c)).toBe(true);
        expect(at(board, lesson.focus)).not.toBeNull();
      }
      expect(lesson.steps.length).toBeGreaterThan(0);
      for (const step of lesson.steps) {
        const legal = legalMoves(board, step.from);
        const keys = legal.map(moveKey);
        expect(keys, lesson.id + ' 的这一步不合规则').toContain(moveKey(step));
        expect(step.say.length).toBeGreaterThan(0);
        board = applyMove(board, step);
      }
    }
  });

  it('每课的文案不含占位符', () => {
    for (const lesson of LESSONS) {
      const text = [lesson.title, lesson.tag, lesson.summary, lesson.takeaway].join(' ');
      expect(text).not.toMatch(/TODO|TBD|xxx/i);
      for (const step of lesson.steps) {
        expect(step.say).not.toMatch(/TODO|TBD|xxx/i);
      }
    }
  });

  it('每道杀法题都有解，且标准答案的第一手在杀着里', () => {
    for (const puzzle of PUZZLES) {
      const board = parseBoard(puzzle.board);
      expect(isInCheck(board, 'red'), puzzle.id + ' 不该一上来就被将军').toBe(false);
      expect(isCheckmate(board, 'black'), puzzle.id + ' 不该一上来就无着').toBe(false);
      const mates = findMate(board, puzzle.depth);
      expect(mates, puzzle.id + ' 找不到杀着').not.toBeNull();
      const first = puzzle.answer.split(' ')[0];
      const texts = (mates ?? []).map((m) => moveToNotation(board, m));
      expect(texts, puzzle.id + ' 的标准答案第一手不在杀着里').toContain(first);
    }
  });

  it('每道杀法题的起始盘面都是合法局面：将帅不照面、双方都没被将军', () => {
    for (const puzzle of PUZZLES) {
      const board = parseBoard(puzzle.board);
      // 排局最常见的错就是把帅留在第 5 路跟将照面——那样红方只有「垫住」一种走法，
      // 题目看起来能解，实际是规则上不存在的局面。
      expect(kingsFacing(board), puzzle.id + ' 将帅照面了').toBe(false);
      expect(isInCheck(board, 'black'), puzzle.id + ' 黑方一上来就被将军').toBe(false);
    }
  });

  it('标准答案的步数与允许步数一致', () => {
    for (const puzzle of PUZZLES) {
      const moves = puzzle.answer.split(' ');
      expect(moves.length).toBe(puzzle.depth === 1 ? 1 : 3);
    }
  });
});
