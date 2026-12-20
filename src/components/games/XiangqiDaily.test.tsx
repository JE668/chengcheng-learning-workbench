import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

vi.mock('@/lib/game-run-client', () => ({
  getGameSeed: () => 12,
  recordGameAction: vi.fn(),
}));

import XiangqiDaily from '@/components/games/XiangqiDaily';
import {
  XIANGQI_DAILY_BASE,
  XIANGQI_DAILY_HINT_COST,
  XIANGQI_DAILY_REVEAL_COST,
  puzzleForSeed,
} from '@/lib/game-rules/xiangqi-daily';
import { allLegalMoves, parseBoard } from '@/lib/xiangqi/board';
import { mateInOne } from '@/lib/xiangqi/solver';
import { recordGameAction } from '@/lib/game-run-client';
import { loadRecap } from '@/lib/game-recap';
import { readRunLog } from '@/lib/game-weekly';
import { TAG_MISS_KEY, weeklyTopTags } from '@/lib/game-tags-log';

const SEED = 12;
const puzzle = puzzleForSeed(SEED);
const startBoard = parseBoard(puzzle.board);
const answer = mateInOne(startBoard)[0];
const wrong = allLegalMoves(startBoard, 'red').find(
  (m) => m.from.r !== answer.from.r || m.from.c !== answer.from.c || m.to.r !== answer.to.r
);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function play(move: typeof answer) {
  click('xq-cell-' + move.from.r + '-' + move.from.c);
  click('xq-cell-' + move.to.r + '-' + move.to.c);
}

function renderGame() {
  const onFinish = vi.fn();
  render(<XiangqiDaily onFinish={onFinish} />);
  return onFinish;
}

beforeEach(() => {
  vi.mocked(recordGameAction).mockClear();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('象棋每日一题', () => {
  it('开局就摆好今天这道题，满分写在分牌上', () => {
    renderGame();
    expect(q('xiangqi-daily')).toBeTruthy();
    expect(q('xq-daily-board')).toBeTruthy();
    expect(q('xq-daily-tip')!.textContent).toContain('轮到红方');
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(String(XIANGQI_DAILY_BASE));
    expect(q('xq-daily-score')!.textContent).toContain(String(XIANGQI_DAILY_BASE));
    expect(q('xq-daily-hint-text')).toBeNull();
    expect(q('xq-daily-answer-text')).toBeNull();
  });

  it('走错一步不扣分，盘面也不动', () => {
    const onFinish = renderGame();
    play(wrong!);
    expect(q('xq-daily-tip')!.getAttribute('data-won')).toBe('false');
    expect(q('xq-daily-tip')!.textContent).not.toContain('绝杀');
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(String(XIANGQI_DAILY_BASE));
    expect(onFinish).not.toHaveBeenCalled();
    // 走错也照样记进流水，服务端重放时会数成「试了几手」
    expect(recordGameAction).toHaveBeenCalledWith([
      'move',
      wrong!.from.r,
      wrong!.from.c,
      wrong!.to.r,
      wrong!.to.c,
    ]);
  });

  it('走对就绝杀：拿满分并把分数交给外层', () => {
    const onFinish = renderGame();
    play(answer);
    expect(q('xq-daily-tip')!.getAttribute('data-won')).toBe('true');
    expect(q('xq-daily-tip')!.textContent).toContain('绝杀');
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(String(XIANGQI_DAILY_BASE));
    expect(q('xq-daily-moves')!.textContent).toContain('车九平五');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(XIANGQI_DAILY_BASE);
  });

  it('开提示扣分，提示与答案都记进流水', () => {
    const onFinish = renderGame();
    click('xq-daily-hint');
    expect(q('xq-daily-hint-text')!.textContent).toContain(puzzle.hint);
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(
      String(XIANGQI_DAILY_BASE - XIANGQI_DAILY_HINT_COST)
    );
    play(answer);
    expect(onFinish).toHaveBeenCalledWith(XIANGQI_DAILY_BASE - XIANGQI_DAILY_HINT_COST);
    expect(recordGameAction).toHaveBeenCalledWith(['hint']);
  });

  it('看答案只扣一次，答案与分支讲解一起展开', () => {
    const onFinish = renderGame();
    click('xq-daily-reveal');
    expect(q('xq-daily-answer-text')!.textContent).toContain(puzzle.answer);
    expect(q('xq-daily-branches')).toBeTruthy();
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(
      String(XIANGQI_DAILY_BASE - XIANGQI_DAILY_REVEAL_COST)
    );
    // 看过一次按钮就锁上，再点也不会重复扣分
    expect((q('xq-daily-reveal') as HTMLButtonElement).disabled).toBe(true);
    click('xq-daily-reveal');
    expect(q('xq-daily-score')!.getAttribute('data-score')).toBe(
      String(XIANGQI_DAILY_BASE - XIANGQI_DAILY_REVEAL_COST)
    );
    expect(recordGameAction).toHaveBeenCalledTimes(1);
    play(answer);
    expect(onFinish).toHaveBeenCalledWith(XIANGQI_DAILY_BASE - XIANGQI_DAILY_REVEAL_COST);
  });

  it('重来只清盘面，不重置已经花掉的提示', () => {
    const onFinish = renderGame();
    play(wrong!);
    click('xq-daily-reset');
    expect(q('xq-daily-tip')!.textContent).toContain('重来一遍');
    expect(q('xq-daily-moves')).toBeNull();
    play(answer);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

describe('象棋每日一题 · 复盘', () => {
  it('同一类杀法连错两次再解出来：复盘点名题型，流水记 1/3', () => {
    const onFinish = renderGame();
    play(wrong!);
    play(wrong!);
    play(answer);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const recap = loadRecap('xiangqi-daily');
    expect(recap).not.toBeNull();
    expect(recap!.total).toBe(3);
    expect(recap!.correct).toBe(1);
    expect(recap!.weakTag).toBe(puzzle.tag);
    expect(recap!.lines.join(' ')).toContain('「' + puzzle.tag + '」错了 2 次');
    const log = readRunLog();
    expect(log[log.length - 1]).toMatchObject({
      gameId: 'xiangqi-daily',
      correct: 1,
      total: 3,
      score: XIANGQI_DAILY_BASE,
    });
    expect(window.localStorage.getItem(TAG_MISS_KEY) ?? '').toContain('xiangqi-daily');
    const top = weeklyTopTags();
    expect(
      top.some((t) => t.gameId === 'xiangqi-daily' && t.tag === puzzle.tag && t.wrong === 2)
    ).toBe(true);
  });
});
