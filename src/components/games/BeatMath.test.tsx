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

import BeatMath from '@/components/games/BeatMath';
import {
  BEAT_BASE_SCORE,
  BEAT_LEVELS,
  BEAT_PERFECT_BONUS,
  BEAT_STREAK_BONUS,
  BEAT_WIN_MISS_BONUS,
  buildBeatRun,
} from '@/lib/game-rules/beat-math';

const SEED = 2026;
const LV = 1;
const cfg = BEAT_LEVELS[LV - 1];
const rounds = buildBeatRun(SEED, LV);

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
      score += BEAT_BASE_SCORE + BEAT_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

function playAll(onFinish: (score: number) => void, seq: boolean[]) {
  render(<BeatMath onFinish={onFinish} level={LV} />);
  advance(1);
  seq.forEach((ok, i) => {
    const round = rounds[i];
    const digit = ok ? round.digit : (round.digit + 1) % 10;
    click('key-' + digit);
    advance(500);
  });
  advance(1200);
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/games/beat-math?seed=' + SEED);
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('节拍算数', () => {
  it('开局摆出机会数、节拍条与十个数字键', () => {
    render(<BeatMath onFinish={vi.fn()} level={LV} />);
    advance(1);
    expect(q('beat-math')).toBeTruthy();
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses));
    expect(q('beat-count')!.getAttribute('data-count')).toBe('0');
    expect(document.querySelectorAll('[data-testid^="beat-"]').length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll('[data-done]').length).toBe(cfg.goal);
    expect(document.querySelectorAll('[data-digit]').length).toBe(10);
    expect(q('beat')!.textContent).toContain('= ?');
    expect(q('beat-tip')!.textContent).toContain('跟着节拍走');
    expect(q('beat-result')).toBeNull();
  });

  it('敲对个位就前进一拍并加分', () => {
    const onFinish = vi.fn();
    render(<BeatMath onFinish={onFinish} level={LV} />);
    advance(1);
    click('key-' + rounds[0].digit);
    expect(q('beat-score')!.textContent).toBe('20');
    expect(q('beat-tip')!.textContent).toContain('正好一拍');
    advance(500);
    expect(q('beat-count')!.getAttribute('data-count')).toBe('1');
    expect(q('beat')!.textContent).toContain(rounds[1].text);
  });

  it('敲偏一拍就少一次机会，然后进下一拍', () => {
    render(<BeatMath onFinish={vi.fn()} level={LV} />);
    advance(1);
    click('key-' + ((rounds[0].digit + 1) % 10));
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('beat-tip')!.textContent).toContain('敲偏');
    advance(500);
    expect(q('beat-count')!.getAttribute('data-count')).toBe('1');
  });

  it('发呆到计时器走完就算踩空', () => {
    render(<BeatMath onFinish={vi.fn()} level={LV} />);
    advance(1);
    advance(cfg.msPerBeat);
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('beat-tip')!.textContent).toContain('踩空');
    advance(500);
    expect(q('beat-count')!.getAttribute('data-count')).toBe('1');
  });

  it('整场走完结算，分数与服务端重放口径一致', () => {
    const onFinish = vi.fn();
    playAll(
      onFinish,
      rounds.map(() => true)
    );
    expect(q('beat-result')!.textContent).toContain('整场拍子走完了');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(
      simScore(rounds.map(() => true)) +
        cfg.goal * BEAT_PERFECT_BONUS +
        cfg.misses * BEAT_WIN_MISS_BONUS
    );
  });

  it('机会用完就下场，结算照旧只走一次', () => {
    const onFinish = vi.fn();
    playAll(
      onFinish,
      rounds.map((_, i) => i >= cfg.misses)
    );
    expect(q('beat-result')!.textContent).toContain('机会用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
