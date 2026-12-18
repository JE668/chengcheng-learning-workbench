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

vi.mock('@/lib/speak', () => ({
  speakEn: vi.fn(),
  speakZh: vi.fn(),
  speakPinyin: vi.fn(),
  playTts: vi.fn(() => Promise.resolve()),
  playTtsEnd: vi.fn(() => Promise.resolve()),
}));

import WordMatch from '@/components/games/WordMatch';
import {
  MATCH_BASE_SCORE,
  MATCH_LEVELS,
  MATCH_PERFECT_BONUS,
  MATCH_STREAK_BONUS,
  MATCH_WIN_MISS_BONUS,
  buildMatchRun,
} from '@/lib/game-rules/word-match';

const SEED = 1234;
const LV = 1;
const cfg = MATCH_LEVELS[LV - 1];
const rounds = buildMatchRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端同口径：连对累加 base + bonus*(streak-1)，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += MATCH_BASE_SCORE + MATCH_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 一个错的词牌下标：任取一个不是答案的。 */
function wrongCard(r: (typeof rounds)[number]): number {
  return (r.answer + 1) % r.cards.length;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/word-match?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('听音取词牌 word-match', () => {
  it('首帧摆出词牌架、空订单夹与满格掉牌次数', () => {
    render(<WordMatch onFinish={vi.fn()} level={LV} />);
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses));
    expect(q('card-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('第 1 单');
    expect(q('order')!.textContent).not.toContain(rounds[0].entry.en);
    expect(q('hang')!.textContent).toContain('还空着');
    const cards = document.querySelectorAll('[data-zh]');
    expect(cards).toHaveLength(cfg.options);
    for (const card of Array.from(cards)) expect(card.getAttribute('data-zh')).toBeTruthy();
    expect(q('match-tip')!.textContent).toContain('听一听');
    expect(q('match-result')).toBeNull();
  });

  it('挂对词牌：订单夹显示中文，一次就挂对再加 8，760ms 后换下一单', () => {
    render(<WordMatch onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    click('card-' + first.answer);
    expect(q('hang')!.textContent).toContain(first.entry.zh);
    expect(q('match-score')!.textContent).toContain(String(MATCH_BASE_SCORE + MATCH_PERFECT_BONUS));
    expect(q('match-tip')!.textContent).toContain('一挂就对');
    expect(q('card-count')!.getAttribute('data-count')).toBe('0');
    advance(760);
    expect(q('card-count')!.getAttribute('data-count')).toBe('1');
    expect(q('hang')!.textContent).toContain('还空着');
  });

  it('挂错词牌：掉一次牌，提示说出它真正的意思，之后还能挂对', () => {
    render(<WordMatch onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const bad = wrongCard(first);
    click('card-' + bad);
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('card-count')!.getAttribute('data-count')).toBe('0');
    expect(q('match-tip')!.textContent).toContain('掉了');
    advance(1200);
    expect((q('card-' + first.answer) as HTMLButtonElement).disabled).toBe(false);
    click('card-' + first.answer);
    advance(760);
    expect(q('card-count')!.getAttribute('data-count')).toBe('1');
  });

  it('全部挂上：结算 = 逐题分 + 完美分 + 剩余机会奖励，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<WordMatch onFinish={onFinish} level={LV} />);
    for (const r of rounds) {
      click('card-' + r.answer);
      advance(760);
    }
    expect(q('match-result')!.textContent).toContain('词牌全都挂上了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(rounds.map(() => true)) +
        rounds.length * MATCH_PERFECT_BONUS +
        cfg.misses * MATCH_WIN_MISS_BONUS
    );
  });

  it('掉牌次数用光：结算页出现，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<WordMatch onFinish={onFinish} level={LV} />);
    const bad = wrongCard(rounds[0]);
    for (let i = 0; i < cfg.misses; i += 1) {
      click('card-' + bad);
      advance(1200);
    }
    expect(q('miss-count')!.getAttribute('data-count')).toBe('0');
    expect(q('match-result')!.textContent).toContain('掉牌掉得太多啦');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
