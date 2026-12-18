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

import HanziSignshop from '@/components/games/HanziSignshop';
import { buildShopRun } from '@/lib/game-rules/hanzi-signshop';

const SEED = 777;
const rounds = buildShopRun(SEED, 1);

function pickCorrect(roundIdx: number) {
  const r = rounds[roundIdx];
  fireEvent.click(document.querySelector('[data-testid="left-option-' + r.word.left + '"]')!);
  fireEvent.click(document.querySelector('[data-testid="right-option-' + r.word.right + '"]')!);
}

function brush() {
  fireEvent.click(document.querySelector('[data-testid="brush-btn"]')!);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/hanzi-signshop?seed=' + SEED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('<HanziSignshop /> 识字招牌铺', () => {
  it('首帧按种子出第一单：显示灯笼/招牌数，左右两排选项都在', () => {
    const { container } = render(<HanziSignshop level={1} onFinish={() => {}} />);
    const first = rounds[0];
    expect(container.querySelector('[data-testid="hanzi-signshop"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '4'
    );
    expect(container.querySelector('[data-testid="signboard-count"]')?.textContent).toBe('0');
    const leftBtns = container.querySelectorAll('[data-testid^="left-option-"]');
    const rightBtns = container.querySelectorAll('[data-testid^="right-option-"]');
    expect(leftBtns.length).toBe(first.leftOptions.length);
    expect(rightBtns.length).toBe(first.rightOptions.length);
    expect(container.textContent).toContain(first.word.customerName);
  });

  it('选齐两件部件后才出现「刷墨挂牌」；挂牌正确得分、熄灯不变', () => {
    const { container } = render(<HanziSignshop level={1} onFinish={() => {}} />);
    const r = rounds[0];
    expect(container.querySelector('[data-testid="brush-btn"]')).toBeNull();
    fireEvent.click(container.querySelector('[data-testid="left-option-' + r.word.left + '"]')!);
    expect(container.querySelector('[data-testid="brush-btn"]')).toBeNull();
    fireEvent.click(container.querySelector('[data-testid="right-option-' + r.word.right + '"]')!);
    expect(container.querySelector('[data-testid="brush-btn"]')).toBeTruthy();
    brush();
    expect(container.querySelector('[data-testid="hanzi-score"]')?.textContent).toContain('12');
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '4'
    );
    expect(container.querySelector('[data-testid="signboard-count"]')?.textContent).toBe('1');
  });

  it('挂错熄一盏灯笼并给纠错提示，1.3 秒后可继续答同一单', () => {
    const { container } = render(<HanziSignshop level={1} onFinish={() => {}} />);
    const r = rounds[0];
    const wrongLeft = r.leftOptions.find((o) => o.id !== r.word.left)!;
    fireEvent.click(container.querySelector('[data-testid="left-option-' + wrongLeft.id + '"]')!);
    fireEvent.click(container.querySelector('[data-testid="right-option-' + r.word.right + '"]')!);
    brush();
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '3'
    );
    expect(container.querySelector('[role="status"]')?.textContent).toContain('偏旁');
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '3'
    );
    pickCorrect(0);
    brush();
    expect(container.querySelector('[data-testid="signboard-count"]')?.textContent).toBe('1');
  });

  it('一路全对挂满 6 块招牌后结算：分数 = 连对分 + 剩余灯笼奖励', () => {
    const onFinish = vi.fn();
    const { container } = render(<HanziSignshop level={1} onFinish={onFinish} />);
    for (let i = 0; i < rounds.length; i++) {
      pickCorrect(i);
      brush();
      if (i < rounds.length - 1) {
        act(() => {
          vi.advanceTimersByTime(1500);
        });
        expect(container.querySelector('[data-testid="signboard-count"]')?.textContent).toBe(
          String(i + 1)
        );
      }
    }
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    // 6 次连对：6*12 + 3*(0+1+2+3+4+5) = 117；剩 4 盏灯笼 +40
    expect(onFinish).toHaveBeenCalledWith(157);
  });

  it('先错一次再全对：连对清零，结算分不含错一次的连击，灯笼少一盏', () => {
    const onFinish = vi.fn();
    const { container } = render(<HanziSignshop level={1} onFinish={onFinish} />);
    const r0 = rounds[0];
    fireEvent.click(
      container.querySelector(
        '[data-testid="left-option-' + r0.leftOptions.find((o) => o.id !== r0.word.left)!.id + '"]'
      )!
    );
    fireEvent.click(container.querySelector('[data-testid="right-option-' + r0.word.right + '"]')!);
    brush();
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    for (let i = 0; i < rounds.length; i++) {
      pickCorrect(i);
      brush();
      act(() => {
        vi.advanceTimersByTime(i < rounds.length - 1 ? 1500 : 1700);
      });
    }
    // 6 次连对 117 + 剩 3 盏灯笼 30 = 147
    expect(onFinish).toHaveBeenCalledWith(147);
  });

  it('客人耐心归零：熄一盏灯笼并记一次超时', () => {
    const onFinish = vi.fn();
    const { container } = render(<HanziSignshop level={1} onFinish={onFinish} />);
    act(() => {
      vi.advanceTimersByTime(20100);
    });
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '3'
    );
    const status = container.querySelector('[role="status"]');
    expect(status?.textContent ?? '').toContain('客人');
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(container.querySelector('[data-testid="lanterns"]')?.getAttribute('data-count')).toBe(
      '3'
    );
    expect(container.querySelector('[data-testid="left-rack"]')).toBeTruthy();
  });
});
