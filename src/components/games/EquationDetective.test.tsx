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

import EquationDetective from '@/components/games/EquationDetective';
import {
  EQ_BASE_SCORE,
  EQ_LEVELS,
  EQ_PERFECT_BONUS,
  EQ_STREAK_BONUS,
  EQ_WIN_MISS_BONUS,
  buildEqRun,
} from '@/lib/game-rules/equation-detective';

const SEED = 2026;
const LV = 1;
const cfg = EQ_LEVELS[LV - 1];
const rounds = buildEqRun(SEED, LV);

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
      score += EQ_BASE_SCORE + EQ_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 与错行不同的任意一行 */
function wrongPick(i: number) {
  return (rounds[i].wrongIndex + 1) % rounds[i].lines.length;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/equation-detective?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('算式侦探 equation-detective', () => {
  it('首帧：三次放大镜、第一案的几行算式都摆出来', () => {
    render(<EquationDetective onFinish={vi.fn()} level={LV} />);
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses));
    expect(q('case-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('第 1 案');
    const steps = document.querySelectorAll('[data-testid^="step-"]');
    expect(steps).toHaveLength(rounds[0].lines.length);
    for (const step of steps) expect(step.getAttribute('data-wrong')).toBe('0');
    expect(q('eq-tip')!.textContent).toContain('验算');
  });

  it('圈对错行：拿连对分与零差错奖励，900ms 后换下一案', () => {
    render(<EquationDetective onFinish={vi.fn()} level={LV} />);
    click('step-' + rounds[0].wrongIndex);
    expect(q('eq-tip')!.textContent).toContain('找到了');
    expect(q('eq-tip')!.textContent).toContain(String(rounds[0].truth));
    expect(q('step-' + rounds[0].wrongIndex)!.getAttribute('data-wrong')).toBe('1');
    const expected = EQ_BASE_SCORE + EQ_PERFECT_BONUS;
    expect(q('eq-score')!.textContent).toContain(String(expected));
    advance(900);
    expect(q('case-count')!.getAttribute('data-count')).toBe('1');
    expect(q('order')!.textContent).toContain('第 2 案');
  });

  it('圈错一行：少一次放大镜，这一案还能接着圈', () => {
    render(<EquationDetective onFinish={vi.fn()} level={LV} />);
    click('step-' + wrongPick(0));
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('eq-tip')!.textContent).toContain('验算没错');
    expect(q('case-count')!.getAttribute('data-count')).toBe('0');
    expect(q('eq-score')!.textContent).toContain('0');
  });

  it('全部圈对：分数 = 连对分 + 每案零差错 + 剩余放大镜，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<EquationDetective onFinish={onFinish} level={LV} />);
    for (const round of rounds) {
      click('step-' + round.wrongIndex);
      advance(900);
    }
    expect(q('eq-result')!.textContent).toContain('案卷全都归档了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(rounds.map(() => true)) +
      rounds.length * EQ_PERFECT_BONUS +
      cfg.misses * EQ_WIN_MISS_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('先圈错一次再圈对：那一案没有零差错奖励', () => {
    const onFinish = vi.fn();
    render(<EquationDetective onFinish={onFinish} level={LV} />);
    click('step-' + wrongPick(0));
    for (const round of rounds) {
      click('step-' + round.wrongIndex);
      advance(900);
    }
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore([false, ...rounds.map(() => true)]) +
      (rounds.length - 1) * EQ_PERFECT_BONUS +
      (cfg.misses - 1) * EQ_WIN_MISS_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('放大镜用光：这一班收工，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<EquationDetective onFinish={onFinish} level={LV} />);
    for (let i = 0; i < cfg.misses; i += 1) click('step-' + wrongPick(0));
    expect(q('miss-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('eq-result')!.textContent).toContain('放大镜用完了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
