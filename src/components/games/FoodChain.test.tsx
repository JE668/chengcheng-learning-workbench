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

import FoodChain from '@/components/games/FoodChain';
import {
  CHAIN_BASE_SCORE,
  CHAIN_LEVELS,
  CHAIN_PERFECT_BONUS,
  CHAIN_STREAK_BONUS,
  CHAIN_WIN_ENERGY_BONUS,
  buildChainRun,
  type ChainRound,
} from '@/lib/game-rules/food-chain';

const SEED = 777;
const LV = 1;
const cfg = CHAIN_LEVELS[LV - 1];
const rounds = buildChainRun(SEED, LV);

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
      score += CHAIN_BASE_SCORE + CHAIN_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 这一环该点哪张卡 */
function idxOf(round: ChainRound, pos: number): number {
  return round.rack.indexOf(round.chain.steps[pos].id);
}

/** 这一链里一定错的那张卡（干扰卡，不在本链任何一环） */
function wrongIdx(round: ChainRound): number {
  const ids = round.chain.steps.map((s) => s.id);
  return round.rack.findIndex((id) => !ids.includes(id));
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/food-chain?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('草原食物链 food-chain', () => {
  it('首帧摆好提示卡、起点槽位与生物卡', () => {
    render(<FoodChain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const steps = first.chain.steps;
    expect(q('energy-count')!.getAttribute('data-count')).toBe(String(cfg.energy));
    expect(q('chain-count')!.getAttribute('data-count')).toBe('0');
    expect(q('hint')!.textContent).toContain(steps[0].name);
    expect(q('hint')!.textContent).toContain(steps[steps.length - 1].name);
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('1');
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
    expect(document.querySelectorAll('[data-testid^="slot-"]').length).toBe(steps.length);
    expect(document.querySelectorAll('[data-testid^="tile-"]').length).toBe(first.rack.length);
    expect(q('tile-0')!.getAttribute('data-step')).toBe(first.rack[0]);
    expect(q('chain-tip')!.textContent).toContain('谁吃谁');
  });

  it('接对一环就往前一格，整链接通给出科普并进下一链', () => {
    render(<FoodChain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const steps = first.chain.steps;
    click('tile-' + idxOf(first, 1));
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('1');
    expect(q('chain-tip')!.textContent).toContain('再找下一环');
    expect(q('chain-score')!.textContent).toContain(String(simScore([true])));

    for (let p = 2; p < steps.length; p += 1) {
      click('tile-' + idxOf(first, p));
    }
    expect(q('chain-tip')!.textContent).toContain('一次都没断');
    expect(q('eco-note')!.textContent).toContain(first.chain.zh);
    const expected = simScore(new Array(steps.length - 1).fill(true)) + CHAIN_PERFECT_BONUS;
    expect(q('chain-score')!.textContent).toContain(String(expected));

    advance(800);
    expect(q('chain-count')!.getAttribute('data-count')).toBe('1');
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('1');
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
    expect(q('tile-0')!.getAttribute('data-used')).toBe('0');
    expect(q('eco-note')).toBeNull();
  });

  it('接错一环就断链，废一格能量，那张卡还能再用', () => {
    render(<FoodChain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const bad = wrongIdx(first);
    expect(bad).toBeGreaterThanOrEqual(0);
    click('tile-' + bad);
    expect(q('energy-count')!.getAttribute('data-count')).toBe(String(cfg.energy - 1));
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
    expect(q('chain-tip')!.textContent).toContain('断链');
    expect(q('tile-' + bad)!.getAttribute('data-used')).toBe('0');
    expect(q('chain-score')!.textContent).toContain('0');
  });

  it('全部链接通就结算，剩余能量换成奖励分', () => {
    const onFinish = vi.fn();
    render(<FoodChain onFinish={onFinish} level={LV} />);
    let total = 0;
    for (let i = 0; i < rounds.length; i += 1) {
      const round = rounds[i];
      const steps = round.chain.steps;
      for (let p = 1; p < steps.length; p += 1) {
        click('tile-' + idxOf(round, p));
      }
      total += steps.length - 1;
      if (i < rounds.length - 1) advance(800);
    }
    expect(q('chain-result')!.textContent).toContain('生态恢复');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const want =
      simScore(new Array(total).fill(true)) +
      rounds.length * CHAIN_PERFECT_BONUS +
      cfg.energy * CHAIN_WIN_ENERGY_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(want);
  });

  it('能量用完就失败结算', () => {
    const onFinish = vi.fn();
    render(<FoodChain onFinish={onFinish} level={LV} />);
    const first = rounds[0];
    const bad = wrongIdx(first);
    for (let i = 0; i < cfg.energy; i += 1) {
      click('tile-' + bad);
    }
    expect(q('energy-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    advance(700);
    expect(q('chain-result')!.textContent).toContain('能量用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
