import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import SudokuIsle from '@/components/games/SudokuIsle';
import {
  SUDOKU_BASE_SCORE,
  SUDOKU_LEVELS,
  SUDOKU_PERFECT_BONUS,
  SUDOKU_STREAK_BONUS,
  SUDOKU_WIN_MISTAKE_BONUS,
  buildSudokuPuzzle,
} from '@/lib/game-rules/sudoku-isle';

const SEED = 999;
const LV = 1;
const cfg = SUDOKU_LEVELS[LV - 1];
const puzzle = buildSudokuPuzzle(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*(streak-1)，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += SUDOKU_BASE_SCORE + SUDOKU_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

const cellId = (i: number) => {
  const cell = puzzle.blanks[i];
  return 'cell-r' + cell.row + 'c' + cell.col;
};
const answerOf = (i: number) => {
  const cell = puzzle.blanks[i];
  return puzzle.solution[cell.row * puzzle.size + cell.col];
};

function fillBlank(i: number, value: number) {
  click(cellId(i));
  click('pad-' + value);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/sudoku-isle?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('数独小岛 sudoku-isle', () => {
  it('首帧摆好 4×4 棋盘：提示格不能点、空格全空、数字盘 1–4', () => {
    render(<SudokuIsle onFinish={vi.fn()} level={LV} />);
    expect(q('mistake-count')!.getAttribute('data-count')).toBe(String(cfg.mistakes));
    expect(q('cell-progress')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('1–4');
    const cells = document.querySelectorAll('[data-testid^="cell-r"]');
    expect(cells).toHaveLength(16);
    const givens = Array.from(cells).filter((c) => c.getAttribute('data-given') === '1');
    expect(givens).toHaveLength(cfg.givens);
    for (const g of givens) expect((g as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelectorAll('[data-testid^="pad-"]')).toHaveLength(4);
  });

  it('选中空格放对数字：格子钉住、进度 +1、分数按连对累加', () => {
    render(<SudokuIsle onFinish={vi.fn()} level={LV} />);
    fillBlank(0, answerOf(0));
    expect(q(cellId(0))!.getAttribute('data-value')).toBe(String(answerOf(0)));
    expect(q('cell-progress')!.getAttribute('data-count')).toBe('1');
    expect(q('sudoku-score')!.textContent).toContain(String(SUDOKU_BASE_SCORE));
    expect(q('sudoku-tip')!.textContent).toContain('放对了');
  });

  it('放错数字：少一次潮汐、格子仍然空着，并给出提示', () => {
    render(<SudokuIsle onFinish={vi.fn()} level={LV} />);
    const wrong = (answerOf(0) % puzzle.size) + 1;
    fillBlank(0, wrong);
    expect(q('mistake-count')!.getAttribute('data-count')).toBe(String(cfg.mistakes - 1));
    expect(q(cellId(0))!.getAttribute('data-value')).toBe('0');
    expect(q('cell-progress')!.getAttribute('data-count')).toBe('0');
    expect(q('sudoku-tip')!.textContent).toContain('这一格不是');
  });

  it('全部填满 → 小岛复原，分数 = 连对分 + 完美奖励 + 剩余潮汐奖励', () => {
    const onFinish = vi.fn();
    render(<SudokuIsle onFinish={onFinish} level={LV} />);
    for (let i = 0; i < puzzle.blanks.length; i += 1) fillBlank(i, answerOf(i));
    expect(q('sudoku-result')!.textContent).toContain('小岛复原啦');
    advance(900);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const n = puzzle.blanks.length;
    const expected =
      simScore(Array.from({ length: n }, () => true)) +
      SUDOKU_PERFECT_BONUS +
      cfg.mistakes * SUDOKU_WIN_MISTAKE_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('潮汐用光 → 海浪冲回来，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<SudokuIsle onFinish={onFinish} level={LV} />);
    const wrong = (answerOf(0) % puzzle.size) + 1;
    for (let i = 0; i < cfg.mistakes; i += 1) fillBlank(0, wrong);
    // 最后一次放错后 900ms 才收起棋盘
    advance(900);
    expect(q('sudoku-result')!.textContent).toContain('海浪又冲回来了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
