import { describe, expect, it } from 'vitest';
import {
  allLegalMoves,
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
import { LESSONS, PIECE_GUIDE, PUZZLES, UNITS, lessonById, lessonsOf, puzzleById } from './lessons';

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

  it('棋子图鉴七种齐全，指到的课都在基础单元', () => {
    expect(PIECE_GUIDE).toHaveLength(7);
    expect(PIECE_GUIDE.map((g) => g.glyph).join('')).toBe('車馬炮兵士象帥');
    for (const g of PIECE_GUIDE) {
      const lesson = lessonById(g.lessonId);
      expect(lesson, g.key + ' 指到的课不存在').toBeTruthy();
      expect(lesson!.unit, g.key + ' 应该指到基础单元').toBe('basics');
      expect(g.move.length, g.key + ' 的走法说明太短').toBeGreaterThan(6);
    }
  });

  it('基础单元的课覆盖全部七种棋子走法', () => {
    const tags = lessonsOf('basics').map((l) => l.tag);
    for (const piece of ['车', '马', '炮', '兵', '士', '象', '帅']) {
      expect(tags, piece + ' 缺走法课').toContain(piece);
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

  it('分支讲解写的走法在盘面上真实存在：陷阱杀不掉，应手是黑方真能走的', () => {
    for (const puzzle of PUZZLES) {
      const board = parseBoard(puzzle.board);
      const branches = puzzle.branches ?? [];
      expect(branches.length, puzzle.id + ' 至少讲一个分支').toBeGreaterThan(0);
      for (const b of branches) {
        expect(b.say.length, puzzle.id + ' 的分支要写清后果').toBeGreaterThan(0);
        expect(b.say).not.toMatch(/TODO|TBD|xxx/i);
        if (b.kind === 'reply') {
          expect(puzzle.depth, puzzle.id + ' 一步杀没有应手分支').toBe(2);
          const first = puzzle.answer.split(' ')[0];
          const redMove = allLegalMoves(board, 'red').find(
            (m) => moveToNotation(board, m) === first
          );
          expect(redMove, puzzle.id + ' 的正解第一手在盘面上走不出来').toBeTruthy();
          const after = applyMove(board, redMove!);
          const replies = allLegalMoves(after, 'black').map((m) => moveToNotation(after, m));
          expect(replies, puzzle.id + ' 的应手不是黑方能走的').toContain(b.move);
        } else {
          const traps = allLegalMoves(board, 'red').filter(
            (m) => moveToNotation(board, m) === b.move
          );
          expect(traps.length, puzzle.id + ' 的陷阱走法在盘面上不合法').toBeGreaterThan(0);
          for (const trap of traps) {
            expect(
              isCheckmate(applyMove(board, trap), 'black'),
              puzzle.id + ' 的陷阱走法居然将死了'
            ).toBe(false);
          }
        }
      }
    }
  });
});
