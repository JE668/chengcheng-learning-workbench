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

import CompareBalance from '@/components/games/CompareBalance';
import {
  BALANCE_LEVELS,
  BAL_BASE_SCORE,
  BAL_PERFECT_BONUS,
  BAL_STREAK_BONUS,
  BAL_WIN_HEART_BONUS,
  buildBalanceRun,
  tiltDeg,
} from '@/lib/game-rules/compare-balance';

const SEED = 7;
const LV = 1;
const cfg = BALANCE_LEVELS[LV - 1];
const rounds = buildBalanceRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');
const num = (id: string) => Number(q(id)!.getAttribute('data-count'));
function click(id: string) {
  fireEvent.click(q(id)!);
}
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*(streak-1)。 */
function simScore(n: number): number {
  let s = 0;
  for (let k = 0; k < n; k++) s += BAL_BASE_SCORE + BAL_STREAK_BONUS * k;
  return s;
}
/** 较轻的那一盘：补它就平衡。 */
const lightSide = (i: number) => (rounds[i].heavier === 'left' ? 'right' : 'left');

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/compare-balance?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('tiltDeg 天平倾角纯函数', () => {
  it('相等时水平；左多向右倾；右多向左倾', () => {
    expect(tiltDeg(5, 5)).toBe(0);
    expect(tiltDeg(10, 5)).toBeGreaterThan(0);
    expect(tiltDeg(5, 10)).toBeLessThan(0);
  });

  it('差值越大越斜，封顶正负 18 度', () => {
    expect(tiltDeg(100, 1)).toBe(18);
    expect(tiltDeg(1, 100)).toBe(-18);
    expect(tiltDeg(50, 10)).toBeGreaterThan(tiltDeg(20, 10));
  });
});

describe('buildBalanceRun 出秤规则', () => {
  it('每档秤数与差颗区间一致，cap 等于差加 2', () => {
    for (const lv of [1, 2, 3]) {
      const c = BALANCE_LEVELS[lv - 1];
      const rs = buildBalanceRun(SEED, lv);
      expect(rs.length).toBe(c.goal);
      for (const r of rs) {
        expect(Math.abs(r.left - r.right)).toBe(r.deficit);
        expect(r.deficit).toBeGreaterThanOrEqual(c.minDeficit);
        expect(r.deficit).toBeLessThanOrEqual(c.maxDeficit);
        expect(r.cap).toBe(r.deficit + 2);
        expect(r.heavier).toBe(r.left > r.right ? 'left' : 'right');
        expect(Math.min(r.left, r.right)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('同种子同一局，且一局内不出现同一对数字', () => {
    const a = buildBalanceRun(SEED, 2);
    const b = buildBalanceRun(SEED, 2);
    expect(a).toEqual(b);
    const keys = a.map((r) => r.left + '-' + r.right);
    expect(new Set(keys).size).toBe(keys.length);
    expect(buildBalanceRun(SEED + 1, 2)).not.toEqual(a);
  });
});
describe('<CompareBalance /> 组件', () => {
  it('首帧摆好两盘宝石、宝石池满格，投放按钮可用', () => {
    render(<CompareBalance level={LV} onFinish={() => {}} />);
    expect(num('gem-left-count')).toBe(rounds[0].left);
    expect(num('gem-right-count')).toBe(rounds[0].right);
    expect(num('pool-count')).toBe(cfg.pool);
    expect(q('drop-left')!.hasAttribute('disabled')).toBe(false);
    expect(q('drop-right')!.hasAttribute('disabled')).toBe(false);
    expect(q('order')!.textContent).toContain('一样重');
  });

  it('往轻的一盘补够颗数就成交，并自动换下一秤', () => {
    render(<CompareBalance level={LV} onFinish={() => {}} />);
    const side = lightSide(0);
    for (let k = 0; k < rounds[0].deficit; k++) click('drop-' + side);
    expect(q('balance-tip')!.textContent).toContain('成交');
    expect(q('balance-tip')!.textContent).toContain('精准一秤');
    expect(q('drop-' + side)!.hasAttribute('disabled')).toBe(true);
    advance(700);
    expect(num('gem-left-count')).toBe(rounds[1].left);
    expect(num('gem-right-count')).toBe(rounds[1].right);
  });
  it('放太多就作废这一秤，提示后仍能继续称', () => {
    render(<CompareBalance level={LV} onFinish={() => {}} />);
    for (let k = 0; k < rounds[0].cap; k++) click('drop-' + rounds[0].heavier);
    expect(q('balance-tip')!.textContent).toContain('放太多');
    advance(800);
    expect(num('gem-left-count')).toBe(rounds[1].left);
    expect(num('gem-right-count')).toBe(rounds[1].right);
  });

  it('全部精准称平后结算一次，分数含精准奖励与剩余机会奖励', () => {
    const done: number[] = [];
    render(<CompareBalance level={LV} onFinish={(s) => done.push(s)} />);
    for (let i = 0; i < rounds.length; i++) {
      const side = lightSide(i);
      for (let k = 0; k < rounds[i].deficit; k++) click('drop-' + side);
      advance(i === rounds.length - 1 ? 2000 : 700);
    }
    expect(q('balance-result')!.textContent).toContain('收摊');
    expect(done.length).toBe(1);
    const expectScore =
      simScore(rounds.length) +
      rounds.length * BAL_PERFECT_BONUS +
      cfg.hearts * BAL_WIN_HEART_BONUS;
    expect(done[0]).toBe(expectScore);
  });
});
