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

import ProductionChain from '@/components/games/ProductionChain';
import {
  CHAIN_BASE_SCORE,
  CHAIN_LEVELS,
  CHAIN_PERFECT_BONUS,
  CHAIN_STREAK_BONUS,
  CHAIN_WIN_MISS_BONUS,
  buildChainRun,
} from '@/lib/game-rules/production-chain';

const SEED = 2026;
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

/** 按位从高到低送满一单 */
function fillRound(round: { digits: number[] }) {
  for (let place = 3; place >= 0; place -= 1) {
    for (let i = 0; i < round.digits[place]; i += 1) click('belt-' + place);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/production-chain?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('十进制装桶厂 production-chain', () => {
  it('首帧：四个空桶、四条传送带、订单写着要多少', () => {
    render(<ProductionChain onFinish={vi.fn()} level={LV} />);
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses));
    expect(q('order-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('第 1 单');
    expect(q('order')!.textContent).toContain(String(rounds[0].target));
    expect(q('load')!.getAttribute('data-loaded')).toBe('0');
    expect(q('load')!.getAttribute('data-target')).toBe(String(rounds[0].target));
    const buckets = document.querySelectorAll('[data-testid^="bucket-"]');
    expect(buckets).toHaveLength(4);
    for (const bucket of buckets) expect(bucket.getAttribute('data-count')).toBe('0');
    const belts = document.querySelectorAll('[data-testid^="belt-"]');
    expect(belts).toHaveLength(4);
    expect([...belts].map((b) => b.getAttribute('data-mult'))).toEqual(['1000', '100', '10', '1']);
  });

  it('低档送一次千位就溢缸：少一次工头提醒，桶里不动', () => {
    render(<ProductionChain onFinish={vi.fn()} level={LV} />);
    expect(rounds[0].target).toBeLessThan(1000);
    click('belt-3');
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('chain-tip')!.textContent).toContain('溢缸');
    expect(q('bucket-3')!.getAttribute('data-count')).toBe('0');
    expect(q('load')!.getAttribute('data-loaded')).toBe('0');
  });

  it('个位桶装满 9 个再送就卡带：少一次提醒，桶仍是 9', () => {
    render(<ProductionChain onFinish={vi.fn()} level={LV} />);
    for (let i = 0; i < 9; i += 1) click('belt-0');
    expect(q('bucket-0')!.getAttribute('data-count')).toBe('9');
    click('belt-0');
    expect(q('miss-count')!.getAttribute('data-count')).toBe(String(cfg.misses - 1));
    expect(q('chain-tip')!.textContent).toContain('卡带');
    expect(q('bucket-0')!.getAttribute('data-count')).toBe('9');
  });

  it('正好装够一单：拿连对分与零差错奖励，进下一单', () => {
    render(<ProductionChain onFinish={vi.fn()} level={LV} />);
    fillRound(rounds[0]);
    expect(q('chain-tip')!.textContent).toContain('正好');
    const expected = CHAIN_BASE_SCORE + CHAIN_PERFECT_BONUS;
    expect(q('chain-score')!.textContent).toContain(String(expected));
    advance(900);
    expect(q('order-count')!.getAttribute('data-count')).toBe('1');
    expect(q('load')!.getAttribute('data-loaded')).toBe('0');
    expect(q('bucket-0')!.getAttribute('data-count')).toBe('0');
  });

  it('全部装完：分数 = 连对分 + 每单零差错 + 剩余提醒，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<ProductionChain onFinish={onFinish} level={LV} />);
    for (const round of rounds) {
      fillRound(round);
      advance(900);
    }
    expect(q('chain-result')!.textContent).toContain('全装完了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(rounds.map(() => true)) +
      rounds.length * CHAIN_PERFECT_BONUS +
      cfg.misses * CHAIN_WIN_MISS_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('提醒用光：这一班收工，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<ProductionChain onFinish={onFinish} level={LV} />);
    for (let i = 0; i < cfg.misses; i += 1) {
      click('belt-3');
    }
    expect(q('miss-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('chain-result')!.textContent).toContain('工头提醒用完了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
