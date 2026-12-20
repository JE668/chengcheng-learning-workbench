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

import ToneDetective from '@/components/games/ToneDetective';
import {
  TONE_BASE_SCORE,
  TONE_BAKE_LEVELS,
  TONE_PERFECT_BONUS,
  TONE_STREAK_BONUS,
  TONE_WIN_BURN_BONUS,
  buildToneBakeRun,
} from '@/lib/game-rules/tone-detective';
import { loadRecap } from '@/lib/game-recap';

const SEED = 2026;
const LV = 1;
const cfg = TONE_BAKE_LEVELS[LV - 1];
const rounds = buildToneBakeRun(SEED, LV);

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
      score += TONE_BASE_SCORE + TONE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 一个字的错炉：取任意一个不等于正确声调的炉子。 */
function wrongOven(tone: number): number {
  return tone === 1 ? 2 : 1;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/tone-detective?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('声调烤炉 tone-detective', () => {
  it('首帧摆出四个烤炉与第一炉面团，烤糊次数满格', () => {
    render(<ToneDetective onFinish={vi.fn()} level={LV} />);
    expect(q('burn-count')!.getAttribute('data-count')).toBe(String(cfg.burns));
    expect(q('bread-count')!.getAttribute('data-count')).toBe('0');
    // 音高尺的读数也带 data-tone，这里只看四个烤炉
    const ovens = document.querySelectorAll('[data-testid^="oven-"][data-tone]');
    expect(ovens).toHaveLength(4);
    expect(Array.from(ovens).map((o) => o.getAttribute('data-tone'))).toEqual(['1', '2', '3', '4']);
    expect(q('order')!.textContent).toContain('第 1 炉');
    expect(q('order')!.textContent).not.toContain(rounds[0].word.marked);
    expect(q('tone-tip')!.textContent).toContain('听一听');
    expect(q('tone-result')).toBeNull();
  });

  it('放进对的炉子：一次就过再加 6，760ms 后换下一炉', () => {
    render(<ToneDetective onFinish={vi.fn()} level={LV} />);
    click('oven-' + rounds[0].word.tone);
    expect(q('bake-score')!.textContent).toContain(String(TONE_BASE_SCORE + TONE_PERFECT_BONUS));
    expect(q('tone-tip')!.textContent).toContain('一次就放对');
    expect(q('bread-count')!.getAttribute('data-count')).toBe('0');
    advance(760);
    expect(q('bread-count')!.getAttribute('data-count')).toBe('1');
    expect((q('oven-' + rounds[1].word.tone) as HTMLButtonElement).disabled).toBe(false);
  });

  it('放错炉子：烤糊一次，这一炉重来，提示给出正确声调', () => {
    render(<ToneDetective onFinish={vi.fn()} level={LV} />);
    const bad = wrongOven(rounds[0].word.tone);
    click('oven-' + bad);
    expect(q('burn-count')!.getAttribute('data-count')).toBe(String(cfg.burns - 1));
    expect(q('bread-count')!.getAttribute('data-count')).toBe('0');
    expect(q('tone-tip')!.textContent).toContain('烤糊');
    advance(1200);
    expect((q('oven-' + rounds[0].word.tone) as HTMLButtonElement).disabled).toBe(false);
    click('oven-' + rounds[0].word.tone);
    advance(760);
    expect(q('bread-count')!.getAttribute('data-count')).toBe('1');
  });

  it('全部烤完：结算 = 逐题分 + 完美分 + 剩余机会奖励，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<ToneDetective onFinish={onFinish} level={LV} />);
    for (const r of rounds) {
      click('oven-' + r.word.tone);
      advance(760);
    }
    expect(q('tone-result')!.textContent).toContain('全出完了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(rounds.map(() => true)) +
        rounds.length * TONE_PERFECT_BONUS +
        cfg.burns * TONE_WIN_BURN_BONUS
    );
  });

  it('烤糊次数用光：结算页出现，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<ToneDetective onFinish={onFinish} level={LV} />);
    const bad = wrongOven(rounds[0].word.tone);
    for (let i = 0; i < cfg.burns; i += 1) {
      click('oven-' + bad);
      advance(1200);
    }
    expect(q('burn-count')!.getAttribute('data-count')).toBe('0');
    expect(q('tone-result')!.textContent).toContain('糊味太重');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

describe('声调烤炉 · 复盘', () => {
  it('错了两炉后本地留下「第 N 声」的复盘，结算页读得到', () => {
    window.localStorage.clear();
    const onFinish = vi.fn();
    render(<ToneDetective onFinish={onFinish} level={LV} />);
    const bad = wrongOven(rounds[0].word.tone);
    click('oven-' + bad);
    advance(1200);
    click('oven-' + bad);
    advance(1200);
    for (const r of rounds) {
      click('oven-' + r.word.tone);
      advance(760);
    }
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const recap = loadRecap('tone-detective');
    expect(recap).not.toBeNull();
    expect(recap!.weakTag).toBe('第 ' + rounds[0].word.tone + ' 声');
    expect(recap!.lines.join(' ')).toContain('第 ' + rounds[0].word.tone + ' 声');
  });
});
