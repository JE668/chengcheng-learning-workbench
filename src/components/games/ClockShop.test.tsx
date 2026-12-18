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

import ClockShop from '@/components/games/ClockShop';
import {
  buildClockRun,
  CLOCK_BASE_SCORE,
  CLOCK_BONUS_PER_STREAK,
  CLOCK_CLEAN_BONUS,
  CLOCK_WIN_HEART_BONUS,
  type ClockRound,
} from '@/lib/game-rules/clock-shop';

const SEED = 777;
const rounds1 = buildClockRun(SEED, 1);
const rounds3 = buildClockRun(SEED, 3);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

/** 用按钮把两根指针拨到报修单上的时刻（分针先拨，时针跟着联动，再补整点）。 */
function dialTo(round: ClockRound) {
  for (let i = 0; i < round.minute / 5; i++) fireEvent.click(q('minute-plus')!);
  for (let i = 0; i < round.hour % 12; i++) fireEvent.click(q('hour-plus')!);
}

function deliver() {
  fireEvent.click(q('deliver-btn')!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/clock-shop?seed=' + SEED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('<ClockShop /> 钟表维修铺', () => {
  it('首帧按种子出第一块钟：修好次数/单数/报修单时刻/指针都在 12 点', () => {
    render(<ClockShop level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    expect(q('clock-shop')).toBeTruthy();
    expect(q('hearts')?.getAttribute('data-count')).toBe('4');
    expect(q('order-count')?.textContent).toBe('0/3 单');
    expect(q('target-time')?.textContent).toBe(first.spoken);
    expect(q('customer-line')?.textContent).toContain(first.spoken);
    expect(q('dial')?.getAttribute('data-hour')).toBe(String(first.hour));
    expect(q('dial')?.getAttribute('data-minute')).toBe(String(first.minute));
    expect(q('readout')?.textContent).toBe('12:00');
    expect(q('deliver-btn')?.hasAttribute('disabled')).toBe(false);
  });

  it('分针每拨 5 分钟，时针跟着走 2.5°：拨满 30 分钟读数变 12:30', () => {
    render(<ClockShop level={1} onFinish={() => {}} />);
    for (let i = 0; i < 6; i++) fireEvent.click(q('minute-plus')!);
    expect(q('readout')?.textContent).toBe('12:30');
    expect(q('hour-hand')?.getAttribute('data-deg')).toBe('15');
    expect(q('minute-hand')?.getAttribute('data-deg')).toBe('180');
    fireEvent.click(q('hour-plus')!);
    fireEvent.click(q('hour-plus')!);
    fireEvent.click(q('hour-plus')!);
    expect(q('readout')?.textContent).toBe('3:30');
    expect(q('hour-hand')?.getAttribute('data-deg')).toBe('105');
  });

  it('拨对交付：得基础分 + 一次修好奖励，修好次数不掉，指针归零换下一块钟', () => {
    render(<ClockShop level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    dialTo(first);
    deliver();
    expect(q('clock-score')?.textContent).toContain(String(CLOCK_BASE_SCORE + CLOCK_CLEAN_BONUS));
    expect(q('hearts')?.getAttribute('data-count')).toBe('4');
    expect(q('clock-tip')?.textContent).toContain('修好了');
    advance(1500);
    expect(q('order-count')?.textContent).toBe('1/3 单');
    expect(q('readout')?.textContent).toBe('12:00');
    expect(q('target-time')?.textContent).toBe(rounds1[1].spoken);
  });

  it('没拨对就交活儿：掉一次修好并给出指针提示，1.9 秒后可以再交', () => {
    render(<ClockShop level={1} onFinish={() => {}} />);
    deliver();
    expect(q('hearts')?.getAttribute('data-count')).toBe('3');
    expect(q('clock-tip')?.textContent).toMatch(/分针差|时针/);
    expect(q('deliver-btn')?.hasAttribute('disabled')).toBe(true);
    advance(1900);
    expect(q('deliver-btn')?.hasAttribute('disabled')).toBe(false);
    expect(q('order-count')?.textContent).toBe('0/3 单');
  });

  it('学徒档三块钟全一次修好：总分 = 连对递增 + 三份一次修好奖励 + 剩余修好奖励', () => {
    const onFinish = vi.fn();
    render(<ClockShop level={1} onFinish={onFinish} />);
    rounds1.forEach((r, i) => {
      dialTo(r);
      deliver();
      advance(i + 1 >= rounds1.length ? 1600 : 1500);
    });
    const expectScore =
      3 * CLOCK_BASE_SCORE +
      CLOCK_BONUS_PER_STREAK * 3 +
      3 * CLOCK_CLEAN_BONUS +
      4 * CLOCK_WIN_HEART_BONUS;
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(expectScore);
    expect(q('clock-result')).toBeTruthy();
  });

  it('修好次数掉光就打烊：结算只回调一次', () => {
    const onFinish = vi.fn();
    render(<ClockShop level={1} onFinish={onFinish} />);
    for (let i = 0; i < 4; i++) {
      deliver();
      advance(i === 3 ? 1700 : 1900);
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(q('hearts')?.getAttribute('data-count')).toBe('0');
    expect(q('clock-result')).toBeTruthy();
  });

  it('店长档一刻钟的钟点：分针拨到 3 位置，时针要在 3 和 4 之间', () => {
    render(<ClockShop level={3} onFinish={() => {}} />);
    const r = rounds3.find((x) => x.minute === 45) ?? rounds3[0];
    expect(q('dial')?.getAttribute('data-minute')).toBe(String(rounds3[0].minute));
    dialTo(r);
    expect(q('minute-hand')?.getAttribute('data-deg')).toBe(String(r.minute * 6));
    expect(Number(q('hour-hand')?.getAttribute('data-deg'))).toBe(Math.round(r.expectedHourDeg));
  });
});
