import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  STAR_TIERS_STANDARD,
  useStreakStars,
  type StarCreditMode,
  type StarTier,
} from '@/lib/use-streak-stars';

const POLY_TIERS: readonly StarTier[] = [
  [2, 1],
  [4, 2],
  [6, 3],
];

describe('useStreakStars', () => {
  it('首帧不记星；达到 3 / 6 / 10 各记 1 / 2 / 3 星（each 模式保留历史行为）', () => {
    const record = vi.fn();
    const { rerender } = renderHook(
      ({ streak }: { streak: number }) => useStreakStars(streak, record),
      {
        initialProps: { streak: 0 },
      }
    );
    expect(record).not.toHaveBeenCalled();

    rerender({ streak: 2 });
    expect(record).not.toHaveBeenCalled();

    rerender({ streak: 3 });
    expect(record.mock.calls).toEqual([[1]]);

    rerender({ streak: 4 });
    expect(record.mock.calls).toEqual([[1], [1]]);

    rerender({ streak: 6 });
    expect(record.mock.calls).toEqual([[1], [1], [1], [2]]);

    rerender({ streak: 10 });
    expect(record).toHaveBeenLastCalledWith(3);
    expect(record.mock.calls.slice(-3)).toEqual([[1], [2], [3]]);
  });

  it('同一 streak 重复渲染不重复记星', () => {
    const record = vi.fn();
    const { rerender } = renderHook(
      ({ streak }: { streak: number }) => useStreakStars(streak, record),
      {
        initialProps: { streak: 0 },
      }
    );
    rerender({ streak: 6 });
    rerender({ streak: 6 });
    rerender({ streak: 6 });
    expect(record.mock.calls).toEqual([[1], [2]]);
  });

  it('自定义里程碑（多音字 2 / 4 / 6）', () => {
    const record = vi.fn();
    const { rerender } = renderHook(
      ({ streak }: { streak: number }) => useStreakStars(streak, record, POLY_TIERS),
      { initialProps: { streak: 0 } }
    );
    rerender({ streak: 2 });
    expect(record.mock.calls).toEqual([[1]]);
    rerender({ streak: 4 });
    expect(record.mock.calls.slice(-2)).toEqual([[1], [2]]);
    rerender({ streak: 6 });
    expect(record.mock.calls.slice(-3)).toEqual([[1], [2], [3]]);
  });

  it('highest 模式每次变化只记当前最高一档（汉字变变变 1 / 4 / 7）', () => {
    const tiers: readonly StarTier[] = [
      [1, 1],
      [4, 2],
      [7, 3],
    ];
    const mode: StarCreditMode = 'highest';
    const record = vi.fn();
    const { rerender } = renderHook(
      ({ streak }: { streak: number }) => useStreakStars(streak, record, tiers, mode),
      { initialProps: { streak: 0 } }
    );
    rerender({ streak: 1 });
    rerender({ streak: 4 });
    rerender({ streak: 7 });
    expect(record.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('最高档以上的 streak 只记 3 星', () => {
    const record = vi.fn();
    const { rerender } = renderHook(
      ({ streak }: { streak: number }) => useStreakStars(streak, record),
      {
        initialProps: { streak: 0 },
      }
    );
    rerender({ streak: 15 });
    expect(record.mock.calls).toEqual([[1], [2], [3]]);
    rerender({ streak: 16 });
    expect(record.mock.calls.slice(-3)).toEqual([[1], [2], [3]]);
  });

  it('默认里程碑为 3 / 6 / 10', () => {
    expect(STAR_TIERS_STANDARD).toEqual([
      [3, 1],
      [6, 2],
      [10, 3],
    ]);
  });
});
