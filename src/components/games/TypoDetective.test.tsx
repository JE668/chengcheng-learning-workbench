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

import TypoDetective from '@/components/games/TypoDetective';
import {
  TYPO_BASE_SCORE,
  TYPO_LEVELS,
  TYPO_PERFECT_BONUS,
  TYPO_STREAK_BONUS,
  TYPO_WIN_MAG_BONUS,
  buildTypoRun,
} from '@/lib/game-rules/typo-detective';

const SEED = 2026;
const LV = 1;
const cfg = TYPO_LEVELS[LV - 1];
const rounds = buildTypoRun(SEED, LV);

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
      score += TYPO_BASE_SCORE + TYPO_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/typo-detective?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('错别字侦探 typo-detective', () => {
  it('首帧摊开案卷：句子逐字可点，候选区还锁着', () => {
    render(<TypoDetective onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('magnifier-count')!.getAttribute('data-count')).toBe(String(cfg.magnifiers));
    expect(q('case-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('第 1 案');
    const chars = document.querySelectorAll('[data-testid^="char-"]');
    expect(chars).toHaveLength(first.chars.length);
    expect(q('char-' + first.wrongIndex)!.getAttribute('data-wrong')).toBe('1');
    expect(q('char-' + first.wrongIndex)!.getAttribute('data-state')).toBe('plain');
    expect(q('fix-panel')!.textContent).toContain('先在句子里圈出错字');
    // 候选字牌用 data-char 认，避免把 fix-panel 也算进来
    expect(document.querySelectorAll('[data-char]')).toHaveLength(0);
  });

  it('圈对错字：字被圈红，四块候选字牌摊开', () => {
    render(<TypoDetective onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    click('char-' + first.wrongIndex);
    expect(q('char-' + first.wrongIndex)!.getAttribute('data-state')).toBe('spotted');
    expect(document.querySelectorAll('[data-char]')).toHaveLength(4);
    expect(q('typo-tip')!.textContent).toContain('圈对啦');
    expect(q('typo-score')!.textContent).toContain(String(TYPO_BASE_SCORE));
  });

  it('圈错一个字：少一次放大镜，案子继续', () => {
    render(<TypoDetective onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const other = first.wrongIndex === 0 ? 1 : 0;
    click('char-' + other);
    expect(q('magnifier-count')!.getAttribute('data-count')).toBe(String(cfg.magnifiers - 1));
    expect(q('char-' + other)!.getAttribute('data-state')).toBe('plain');
    expect(q('typo-tip')!.textContent).toContain('没写错');
    // 仍然能继续圈对错字
    click('char-' + first.wrongIndex);
    expect(q('char-' + first.wrongIndex)!.getAttribute('data-state')).toBe('spotted');
  });

  it('挑对正确字：案子结掉、进入下一案', () => {
    render(<TypoDetective onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    click('char-' + first.wrongIndex);
    click('fix-' + first.answerIndex);
    expect(q('char-' + first.wrongIndex)!.getAttribute('data-state')).toBe('fixed');
    expect(q('char-' + first.wrongIndex)!.textContent).toBe(first.correct);
    expect(q('typo-tip')!.textContent).toContain(first.tip.slice(0, 6));
    advance(1100);
    expect(q('case-count')!.getAttribute('data-count')).toBe('1');
    expect(q('order')!.textContent).toContain('第 2 案');
  });

  it('结掉全部案子 → 真相大白，分数 = 连对分 + 完美奖励 + 剩余放大镜奖励', () => {
    const onFinish = vi.fn();
    render(<TypoDetective onFinish={onFinish} level={LV} />);
    for (const round of rounds) {
      click('char-' + round.wrongIndex);
      click('fix-' + round.answerIndex);
      advance(1100);
    }
    expect(q('typo-result')!.textContent).toContain('真相大白');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(Array.from({ length: rounds.length * 2 }, () => true)) +
      rounds.length * TYPO_PERFECT_BONUS +
      cfg.magnifiers * TYPO_WIN_MAG_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('放大镜用光 → 线索断了，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<TypoDetective onFinish={onFinish} level={LV} />);
    const first = rounds[0];
    const other = first.wrongIndex === 0 ? 1 : 0;
    for (let i = 0; i < cfg.magnifiers; i += 1) click('char-' + other);
    expect(q('magnifier-count')!.getAttribute('data-count')).toBe('0');
    expect(q('typo-result')!.textContent).toContain('放大镜用完了');
    advance(900);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
