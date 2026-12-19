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

import TimeTeller from '@/components/games/TimeTeller';
import {
  TELLER_BASE_SCORE,
  TELLER_LEVELS,
  TELLER_PERFECT_BONUS,
  TELLER_STREAK_BONUS,
  TELLER_WIN_SAND_BONUS,
  buildTellerRun,
  sortedIds,
  type TellerRound,
} from '@/lib/game-rules/time-teller';

const SEED = 777;
const LV = 1;
const cfg = TELLER_LEVELS[LV - 1];
const rounds = buildTellerRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*streak，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += TELLER_BASE_SCORE + TELLER_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 这一轮按时间先后该点的卡片下标 */
function orderOf(round: TellerRound): number[] {
  return sortedIds(round).map((id) => round.rack.indexOf(id));
}

/** 这一轮不该第一个点的卡片下标 */
function wrongPick(round: TellerRound): number {
  const want = orderOf(round)[0];
  for (let i = 0; i < round.rack.length; i += 1) {
    if (i !== want) return i;
  }
  return -1;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/time-teller?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('TimeTeller', () => {
  it('开局：沙漏满、第一轮、时间轴空着、卡片架上摆着本轮卡片', () => {
    render(<TimeTeller onFinish={vi.fn()} level={LV} />);
    expect(q('sand-count')!.getAttribute('data-count')).toBe(String(cfg.sand));
    expect(q('round-count')!.getAttribute('data-count')).toBe('0');
    expect(q('teller-score')!.textContent).toContain('0');
    expect(q('teller-prompt')!.textContent).toContain('先后顺序');
    const slots = document.querySelectorAll('[data-testid^="slot-"]');
    expect(slots.length).toBe(cfg.size);
    for (const slot of Array.from(slots)) {
      expect(slot.getAttribute('data-filled')).toBe('0');
    }
    expect(document.querySelectorAll('[data-testid^="card-"]').length).toBe(cfg.size);
    expect(q('teller-tip')!.textContent).toContain('沙漏');
  });

  it('按时间顺序点完一轮：槽位填满、拿到一次排对奖励，再换下一轮', () => {
    render(<TimeTeller onFinish={vi.fn()} level={LV} />);
    const order = orderOf(rounds[0]);
    for (const i of order) click('card-' + i);
    const filled = Array.from(document.querySelectorAll('[data-testid^="slot-"]'));
    for (const slot of filled) {
      expect(slot.getAttribute('data-filled')).toBe('1');
    }
    const expected = simScore(order.map(() => true)) + TELLER_PERFECT_BONUS;
    expect(q('teller-score')!.textContent).toContain(String(expected));
    expect(q('teller-tip')!.textContent).toContain('一次都没点错');
    expect(q('teller-note')!.textContent).toContain('这一轮从');
    advance(800);
    expect(q('round-count')!.getAttribute('data-count')).toBe('1');
    for (const slot of Array.from(document.querySelectorAll('[data-testid^="slot-"]'))) {
      expect(slot.getAttribute('data-filled')).toBe('0');
    }
  });

  it('点早了：沙漏漏一格、那张卡还在架上、这一轮没有排对奖励', () => {
    render(<TimeTeller onFinish={vi.fn()} level={LV} />);
    const bad = wrongPick(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    click('card-' + bad);
    expect(q('sand-count')!.getAttribute('data-count')).toBe(String(cfg.sand - 1));
    expect(q('card-' + bad)!.getAttribute('data-used')).toBe('0');
    expect(q('teller-tip')!.textContent).toContain('还没轮到');
    for (const slot of Array.from(document.querySelectorAll('[data-testid^="slot-"]'))) {
      expect(slot.getAttribute('data-filled')).toBe('0');
    }
    for (const i of orderOf(rounds[0])) click('card-' + i);
    const expected = simScore([false, ...orderOf(rounds[0]).map(() => true)]);
    expect(q('teller-score')!.textContent).toContain(String(expected));
    expect(q('teller-tip')!.textContent).not.toContain('一次都没点错');
  });

  it('三轮全排完：结算分数 = 逐卡分 + 每轮排对奖励 + 剩余沙漏奖励', () => {
    const onFinish = vi.fn();
    render(<TimeTeller onFinish={onFinish} level={LV} />);
    let seq: boolean[] = [];
    for (const round of rounds) {
      const order = orderOf(round);
      for (const i of order) click('card-' + i);
      seq = seq.concat(order.map(() => true));
      advance(800);
    }
    expect(q('teller-result')!.textContent).toContain('全排好了');
    const expected =
      simScore(seq) + rounds.length * TELLER_PERFECT_BONUS + cfg.sand * TELLER_WIN_SAND_BONUS;
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(expected);
  });

  it('沙漏漏光：结算显示漏光，只结算一次且 0 分', () => {
    const onFinish = vi.fn();
    render(<TimeTeller onFinish={onFinish} level={LV} />);
    const bad = wrongPick(rounds[0]);
    for (let i = 0; i < cfg.sand; i += 1) click('card-' + bad);
    expect(q('sand-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    advance(700);
    expect(q('teller-result')!.textContent).toContain('漏光');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
