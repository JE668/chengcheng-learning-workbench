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

import MoneyShop from '@/components/games/MoneyShop';
import {
  buildMoneyRun,
  formatFen,
  greedyCoins,
  MONEY_BASE_SCORE,
  MONEY_BONUS_PER_STREAK,
  MONEY_LEVELS,
  MONEY_OPTIMAL_BONUS,
  MONEY_WIN_HEART_BONUS,
} from '@/lib/game-rules/money-shop';

const SEED = 777;
const rounds1 = buildMoneyRun(SEED, 1);
const rounds3 = buildMoneyRun(SEED, 3);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function place(coins: number[]) {
  for (const c of coins) fireEvent.click(q('coin-' + c)!);
}

function submit() {
  fireEvent.click(q('change-btn')!);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/money-shop?seed=' + SEED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('<MoneyShop /> 算术便利店', () => {
  it('首帧按种子出第一单：好评/订单数/应找金额/钱箱三枚硬币都在', () => {
    render(<MoneyShop level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    expect(q('money-shop')).toBeTruthy();
    expect(q('hearts')?.getAttribute('data-count')).toBe('4');
    expect(q('order-count')?.textContent).toBe('0');
    expect(q('change-amount')?.textContent).toBe(formatFen(first.change));
    expect(q('coin-100')).toBeTruthy();
    expect(q('coin-50')).toBeTruthy();
    expect(q('coin-10')).toBeTruthy();
    expect(q('money-shop')?.textContent).toContain(first.good.name);
  });

  it('盘里为空时不能收钱；放进最省硬币后收下，得分含最省奖励', () => {
    render(<MoneyShop level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    expect(q('change-btn')?.hasAttribute('disabled')).toBe(true);
    place(greedyCoins(first.change));
    expect(q('purse-count')?.textContent).toBe(String(greedyCoins(first.change).length));
    expect(q('purse-total')?.textContent).toBe(formatFen(first.change));
    submit();
    expect(q('money-score')?.textContent).toContain(String(MONEY_BASE_SCORE + MONEY_OPTIMAL_BONUS));
    expect(q('order-count')?.textContent).toBe('1');
    expect(q('hearts')?.getAttribute('data-count')).toBe('4');
  });

  it('钱不够：掉一颗好评并提示还差多少，1.9 秒后可重试同一单', () => {
    render(<MoneyShop level={1} onFinish={() => {}} />);
    fireEvent.click(q('coin-100')!);
    submit();
    expect(q('hearts')?.getAttribute('data-count')).toBe('3');
    expect(q('money-tip')?.textContent ?? '').toContain('还差');
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(q('purse-count')?.textContent).toBe('0');
    place(greedyCoins(rounds1[0].change));
    submit();
    expect(q('order-count')?.textContent).toBe('1');
  });

  it('店长档：钱数对但硬币超标算失败，提示硬币太多', () => {
    render(<MoneyShop level={3} onFinish={() => {}} />);
    const first = rounds3[0];
    expect(first.change).toBe(420);
    // 420 = 100*3 + 50*2 + 10*2 共 7 枚，超过上限 6 枚
    place([100, 100, 100, 50, 50, 10, 10]);
    expect(q('purse-count')?.textContent).toBe('7');
    submit();
    expect(q('hearts')?.getAttribute('data-count')).toBe('2');
    expect(q('money-tip')?.textContent ?? '').toContain('硬币太多');
  });

  it('学徒档一路最省收完 3 单后结算：连对分 + 每单最省奖励 + 剩余好评奖励', () => {
    const onFinish = vi.fn();
    render(<MoneyShop level={1} onFinish={onFinish} />);
    const cfg = MONEY_LEVELS[0];
    rounds1.forEach((r, i) => {
      place(greedyCoins(r.change));
      submit();
      act(() => {
        vi.advanceTimersByTime(i < rounds1.length - 1 ? 1500 : 1700);
      });
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    const streak =
      cfg.goal * MONEY_BASE_SCORE + (MONEY_BONUS_PER_STREAK * cfg.goal * (cfg.goal - 1)) / 2;
    expect(onFinish).toHaveBeenCalledWith(
      streak + cfg.goal * MONEY_OPTIMAL_BONUS + cfg.hearts * MONEY_WIN_HEART_BONUS
    );
  });

  it('好评掉光：结算触发且打烊提示出现', () => {
    const onFinish = vi.fn();
    render(<MoneyShop level={1} onFinish={onFinish} />);
    const cfg = MONEY_LEVELS[0];
    for (let i = 0; i < cfg.hearts; i++) {
      fireEvent.click(q('coin-100')!);
      submit();
      if (i < cfg.hearts - 1) {
        act(() => {
          vi.advanceTimersByTime(1900);
        });
      }
    }
    expect(q('hearts')?.getAttribute('data-count')).toBe('0');
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
