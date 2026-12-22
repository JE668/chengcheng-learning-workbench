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

import MeasurePost from '@/components/games/MeasurePost';
import { judgeAnswer } from '@/lib/ga-engine';
import {
  MEASURE_BASE_SCORE,
  MEASURE_LEVELS,
  MEASURE_PERFECT_BONUS,
  MEASURE_STREAK_BONUS,
  MEASURE_WIN_BURN_BONUS,
  buildMeasureRun,
} from '@/lib/game-rules/measure-post';

const SEED = 1234;
const LV = 1;
const cfg = MEASURE_LEVELS[LV - 1];
const rounds = buildMeasureRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端同口径：judgeAnswer 累加 base + bonus*(streak)，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    const r = judgeAnswer({
      ok: ok ? 'correct' : 'wrong',
      streak,
      base: MEASURE_BASE_SCORE,
      bonusPerStreak: MEASURE_STREAK_BONUS,
    });
    score += r.scoreDelta;
    streak = r.streak;
  }
  return score;
}

function rightIdx(r: (typeof rounds)[number]): number {
  return r.tiles.indexOf(r.item.mw);
}

function wrongIdx(r: (typeof rounds)[number]): number {
  return (rightIdx(r) + 1) % r.tiles.length;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/measure-post?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('量词快递站 measure-post', () => {
  it('首帧：满格邮戳、第 1 件包裹、空邮戳位与一排量词邮戳', () => {
    render(<MeasurePost onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('stamp-count')!.getAttribute('data-count')).toBe(String(cfg.burns));
    expect(q('parcel-count')!.getAttribute('data-count')).toBe('0');
    expect(q('parcel')!.getAttribute('data-noun')).toBe(first.item.noun);
    expect(q('order')!.textContent).toContain(first.item.noun);
    expect(q('order')!.textContent).not.toContain(first.item.mw);
    expect(q('parcel-noun')!.textContent).toBe(first.item.noun);
    expect(q('parcel-slot')!.getAttribute('data-stamped')).toBe('false');
    expect(q('parcel-slot')!.textContent).toBe('？');
    const stamps = document.querySelectorAll('[data-mw]');
    expect(stamps).toHaveLength(cfg.tiles);
    for (const s of Array.from(stamps)) expect(s.getAttribute('data-mw')).toBeTruthy();
    expect(q('post-tip')!.textContent).toContain('邮戳');
    expect(q('post-result')).toBeNull();
  });

  it('盖对邮戳：包裹上出现量词，一次就盖对再加 8，760ms 后换下一件', () => {
    render(<MeasurePost onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    click('stamp-' + rightIdx(first));
    expect(q('parcel-slot')!.getAttribute('data-stamped')).toBe('true');
    expect(q('parcel-slot')!.textContent).toBe(first.item.mw);
    expect(q('post-score')!.textContent).toContain(
      String(MEASURE_BASE_SCORE + MEASURE_PERFECT_BONUS)
    );
    expect(q('post-tip')!.textContent).toContain('一次就盖对');
    expect(q('parcel-count')!.getAttribute('data-count')).toBe('0');
    advance(760);
    expect(q('parcel-count')!.getAttribute('data-count')).toBe('1');
    expect(q('parcel')!.getAttribute('data-noun')).toBe(rounds[1].item.noun);
    expect(q('parcel-slot')!.getAttribute('data-stamped')).toBe('false');
  });

  it('盖错邮戳：掉一次机会，提示说出这样搭配不对，之后还能接着盖对', () => {
    render(<MeasurePost onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const bad = wrongIdx(first);
    click('stamp-' + bad);
    expect(q('stamp-count')!.getAttribute('data-count')).toBe(String(cfg.burns - 1));
    expect(q('parcel-count')!.getAttribute('data-count')).toBe('0');
    expect(q('parcel-slot')!.getAttribute('data-stamped')).toBe('false');
    expect(q('post-tip')!.textContent).toContain('盖错');
    expect(q('post-tip')!.textContent).not.toContain('一次就盖对');
    advance(1200);
    expect((q('stamp-' + rightIdx(first)) as HTMLButtonElement).disabled).toBe(false);
    click('stamp-' + rightIdx(first));
    expect(q('parcel-slot')!.textContent).toBe(first.item.mw);
    // 第一件盖错过一次，这一件就没有完美分：12（错）+ 12（对）
    expect(q('post-score')!.textContent).toContain(String(simScore([false, true])));
    expect(q('post-tip')!.textContent).toContain('盖对了');
    advance(760);
    expect(q('parcel-count')!.getAttribute('data-count')).toBe('1');
    // 下一件一次盖对，重新拿到完美分
    click('stamp-' + rightIdx(rounds[1]));
    expect(q('post-score')!.textContent).toContain(
      String(simScore([false, true, true]) + MEASURE_PERFECT_BONUS)
    );
  });

  it('全部寄完：结算 = 逐题分 + 每件完美分 + 剩余邮戳奖励，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<MeasurePost onFinish={onFinish} level={LV} />);
    for (const r of rounds) {
      click('stamp-' + rightIdx(r));
      advance(760);
    }
    expect(q('post-result')!.textContent).toContain('包裹全都寄出');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(rounds.map(() => true)) +
        rounds.length * MEASURE_PERFECT_BONUS +
        cfg.burns * MEASURE_WIN_BURN_BONUS
    );
  });

  it('邮戳用光：结算页出现，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<MeasurePost onFinish={onFinish} level={LV} />);
    const bad = wrongIdx(rounds[0]);
    for (let i = 0; i < cfg.burns; i += 1) {
      click('stamp-' + bad);
      advance(1200);
    }
    expect(q('stamp-count')!.getAttribute('data-count')).toBe('0');
    expect(q('post-result')!.textContent).toContain('邮戳用光');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
