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

import NumberHop from '@/components/games/NumberHop';
import {
  HOP_BASE_SCORE,
  HOP_LEVELS,
  HOP_PERFECT_BONUS,
  HOP_STREAK_BONUS,
  HOP_WIN_HOP_BONUS,
  buildHopRun,
} from '@/lib/game-rules/number-hop';

const SEED = 777;
const LV = 1;
const cfg = HOP_LEVELS[LV - 1];
const rounds = buildHopRun(SEED, LV);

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
      score += HOP_BASE_SCORE + HOP_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 用不超过 hops 张卡凑到站牌的解（返回卡片下标） */
function solve(round: (typeof rounds)[number]): number[] {
  const dfs = (i: number, sum: number, left: number, picked: number[]): number[] | null => {
    if (sum === round.target) return picked;
    if (left <= 0 || sum > round.target || i >= round.cards.length) return null;
    const withCard = dfs(i + 1, sum + round.cards[i], left - 1, picked.concat([i]));
    if (withCard) return withCard;
    return dfs(i + 1, sum, left, picked);
  };
  return dfs(0, 0, cfg.hops, []) ?? [];
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/number-hop?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('数轴跳格子 number-hop', () => {
  it('首帧摆好站牌、数轴与卡片，青蛙站在 0', () => {
    render(<NumberHop onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('hop-count')!.getAttribute('data-count')).toBe(String(cfg.hops));
    expect(q('station-count')!.getAttribute('data-count')).toBe('0');
    expect(q('station')!.textContent).toContain(String(first.target));
    expect(q('frog')!.getAttribute('data-pos')).toBe('0');
    expect(document.querySelectorAll('[data-testid^="tick-"]').length).toBe(first.target + 1);
    expect(document.querySelectorAll('[data-testid^="card-"]').length).toBe(first.cards.length);
    expect(q('card-0')!.getAttribute('data-value')).toBe(String(first.cards[0]));
    expect(q('hop-tip')!.textContent).toContain('站牌');
  });

  it('按解逐卡跳过去就进下一站，整站没跳过头还有完美分', () => {
    render(<NumberHop onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const path = solve(first);
    path.forEach((idx, i) => {
      click('card-' + idx);
      if (i < path.length - 1) {
        expect(q('frog')!.getAttribute('data-pos')).not.toBe(String(first.target));
      }
    });
    expect(q('hop-tip')!.textContent).toContain('一次都没跳过头');
    const expected = simScore(path.map(() => true)) + HOP_PERFECT_BONUS;
    expect(q('hop-score')!.textContent).toContain(String(expected));
    advance(700);
    expect(q('station-count')!.getAttribute('data-count')).toBe('1');
    expect(q('frog')!.getAttribute('data-pos')).toBe('0');
    expect(q('card-0')!.getAttribute('data-used')).toBe('0');
  });

  it('跳过头就掉河里：废一次跳数，青蛙不动', () => {
    render(<NumberHop onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const bad = first.cards.findIndex((v) => v > first.target);
    expect(bad).toBeGreaterThanOrEqual(0);
    click('card-' + bad);
    expect(q('hop-count')!.getAttribute('data-count')).toBe(String(cfg.hops - 1));
    expect(q('frog')!.getAttribute('data-pos')).toBe('0');
    expect(q('hop-tip')!.textContent).toContain('冲过头');
    // 跳过头不算用掉卡片，还能接着挑别的卡
    expect(q('card-' + bad)!.getAttribute('data-used')).toBe('0');
  });

  it('全部到站：结算写「全部到站」，分数含每站完美分与剩余跳数奖励', () => {
    const onFinish = vi.fn();
    render(<NumberHop onFinish={onFinish} level={LV} />);
    let hopsTotal = 0;
    rounds.forEach((round, i) => {
      const path = solve(round);
      hopsTotal += path.length;
      for (const idx of path) click('card-' + idx);
      if (i < rounds.length - 1) advance(700);
    });
    advance(800);
    expect(q('hop-result')!.textContent).toContain('全部到站');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(Array.from({ length: hopsTotal }, () => true)) +
      rounds.length * HOP_PERFECT_BONUS +
      cfg.hops * HOP_WIN_HOP_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('跳数用完：结算写「跳数用完」，只结算一次', () => {
    const onFinish = vi.fn();
    render(<NumberHop onFinish={onFinish} level={LV} />);
    const bad = rounds[0].cards.findIndex((v) => v > rounds[0].target);
    for (let i = 0; i < cfg.hops; i += 1) click('card-' + bad);
    advance(900);
    advance(700);
    expect(q('hop-result')!.textContent).toContain('跳数用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
