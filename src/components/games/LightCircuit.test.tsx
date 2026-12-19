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

import LightCircuit from '@/components/games/LightCircuit';
import {
  CIRCUIT_BASE_SCORE,
  CIRCUIT_LEVELS,
  CIRCUIT_PERFECT_BONUS,
  CIRCUIT_STREAK_BONUS,
  CIRCUIT_WIN_POWER_BONUS,
  buildCircuitRun,
  distanceToLit,
  flipSwitch,
  isLit,
  type CircuitRound,
} from '@/lib/game-rules/light-circuit';

const SEED = 777;
const LV = 1;
const cfg = CIRCUIT_LEVELS[LV - 1];
const rounds = buildCircuitRun(SEED, LV);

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
      score += CIRCUIT_BASE_SCORE + CIRCUIT_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 这盏灯按「更接近亮」的顺序该拨哪几个开关 */
function planOf(round: CircuitRound): number[] {
  let states = round.puzzle.initial.slice();
  const plan: number[] = [];
  let guard = 0;
  while (!isLit(states, round.puzzle.groups) && guard < 20) {
    guard += 1;
    const before = distanceToLit(states, round.puzzle.groups);
    let moved = false;
    for (let i = 0; i < states.length && !moved; i += 1) {
      const next = flipSwitch(states, i);
      if (distanceToLit(next, round.puzzle.groups) < before) {
        states = next;
        plan.push(i);
        moved = true;
      }
    }
  }
  return plan;
}

/** 拨了也不会更亮的开关（拨错） */
function wrongSwitch(round: CircuitRound): number {
  const states = round.puzzle.initial.slice();
  const before = distanceToLit(states, round.puzzle.groups);
  for (let i = 0; i < states.length; i += 1) {
    if (distanceToLit(flipSwitch(states, i), round.puzzle.groups) >= before) return i;
  }
  return -1;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/light-circuit?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('LightCircuit', () => {
  it('开局：电量满、灯灭、串联组与并联组各一个', () => {
    render(<LightCircuit onFinish={vi.fn()} level={LV} />);
    expect(q('power-count')!.getAttribute('data-count')).toBe(String(cfg.power));
    expect(q('lamp-count')!.getAttribute('data-count')).toBe('0');
    expect(q('bulb')!.getAttribute('data-lit')).toBe('0');
    expect(q('group-0')!.getAttribute('data-kind')).toBe('series');
    expect(q('group-1')!.getAttribute('data-kind')).toBe('parallel');
    expect(document.querySelectorAll('[data-testid^="sw-"]').length).toBe(4);
    expect(q('light-prompt')!.textContent).toContain('最少拨');
  });

  it('按最少步数拨完，灯亮并拿到一次点亮奖励，再进下一盏', () => {
    render(<LightCircuit onFinish={vi.fn()} level={LV} />);
    const plan = planOf(rounds[0]);
    for (const i of plan) click('sw-' + i);
    expect(q('bulb')!.getAttribute('data-lit')).toBe('1');
    const expected = simScore(plan.map(() => true)) + CIRCUIT_PERFECT_BONUS;
    expect(q('light-score')!.textContent).toContain(String(expected));
    expect(q('light-tip')!.textContent).toContain('一次点亮');
    advance(800);
    expect(q('lamp-count')!.getAttribute('data-count')).toBe('1');
    expect(q('bulb')!.getAttribute('data-lit')).toBe('0');
  });

  it('拨错一下：电量少一格、开关弹回去、这盏灯没有完美分', () => {
    render(<LightCircuit onFinish={vi.fn()} level={LV} />);
    const bad = wrongSwitch(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const before = q('sw-' + bad)!.getAttribute('data-state');
    click('sw-' + bad);
    expect(q('power-count')!.getAttribute('data-count')).toBe(String(cfg.power - 1));
    expect(q('sw-' + bad)!.getAttribute('data-state')).toBe(before);
    expect(q('light-tip')!.textContent).toContain('弹回去');
    for (const i of planOf(rounds[0])) click('sw-' + i);
    expect(q('bulb')!.getAttribute('data-lit')).toBe('1');
    const expected = simScore([false, ...planOf(rounds[0]).map(() => true)]);
    expect(q('light-score')!.textContent).toContain(String(expected));
    expect(q('light-tip')!.textContent).not.toContain('一次点亮');
  });

  it('整条街修完：结算分数 = 逐拨分 + 每盏完美分 + 剩余电量奖励', () => {
    const onFinish = vi.fn();
    render(<LightCircuit onFinish={onFinish} level={LV} />);
    let seq: boolean[] = [];
    for (const round of rounds) {
      const plan = planOf(round);
      for (const i of plan) click('sw-' + i);
      seq = seq.concat(plan.map(() => true));
      advance(800);
    }
    expect(q('light-result')!.textContent).toContain('都亮了');
    const expected =
      simScore(seq) +
      rounds.length * CIRCUIT_PERFECT_BONUS +
      (cfg.power - seq.length) * CIRCUIT_WIN_POWER_BONUS;
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(expected);
  });

  it('电量耗光：结算显示电用完了，只结算一次', () => {
    const onFinish = vi.fn();
    render(<LightCircuit onFinish={onFinish} level={LV} />);
    const bad = wrongSwitch(rounds[0]);
    for (let i = 0; i < cfg.power; i += 1) click('sw-' + bad);
    expect(q('power-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    advance(700);
    expect(q('light-result')!.textContent).toContain('电用完了');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
