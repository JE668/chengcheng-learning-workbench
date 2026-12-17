'use client';

import { useEffect, useRef } from 'react';

/** 里程碑：[达到的连续/累计次数, 应记星数]，必须按次数升序。 */
export type StarTier = readonly [at: number, stars: number];

/** 最常见的里程碑：连续 3 / 6 / 10 次 → 记 1 / 2 / 3 星。 */
export const STAR_TIERS_STANDARD: readonly StarTier[] = [
  [3, 1],
  [6, 2],
  [10, 3],
];

/**
 * `each`：每到一个里程碑就记一次星（历史行为：3/6/10 各 record 一次，超过 3 后每次 +1 都会再 record(1)）。
 * `highest`：每次变化只记当前到达的最高一档（不重复补记低档）。
 */
export type StarCreditMode = 'each' | 'highest';

/**
 * 把「streak / 已探索数 变化后按里程碑 record 星」的副作用收进一个 hook。
 *
 * `record` 必须来自 `useModuleProgress()`（useCallback，依赖固定），`tiers` 必须是模块级常量，
 * 这样 effect 的依赖写全后只会在 streak 真正变化时触发，无需 eslint-disable。
 * 用 ref 记住上一次的值：首帧（streak=0）不记星，也不重复提交同一 streak。
 */
export function useStreakStars(
  streak: number,
  record: (stars: number) => void,
  tiers: readonly StarTier[] = STAR_TIERS_STANDARD,
  mode: StarCreditMode = 'each'
): void {
  const prev = useRef(0);
  useEffect(() => {
    if (streak === prev.current) return;
    prev.current = streak;
    if (mode === 'highest') {
      let stars = 0;
      for (const [at, n] of tiers) if (streak >= at && n > stars) stars = n;
      if (stars > 0) record(stars);
      return;
    }
    for (const [at, n] of tiers) if (streak >= at) record(n);
  }, [streak, record, tiers, mode]);
}
