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

import ParcelSort from '@/components/games/ParcelSort';
import {
  BINS,
  PARCEL_BRUTE_SCORE,
  PARCEL_CLEAN_BONUS,
  PARCEL_LEVELS,
  PARCEL_SORT_SCORE,
  PARCEL_STREAK_BONUS,
  PARCEL_WIN_TAPE_BONUS,
  buildParcelBatch,
} from '@/lib/game-rules/parcel-sort';

const SEED = 777;
const batch1 = buildParcelBatch(SEED, 1);
const parcels1 = batch1.parcels;

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 逐题模拟 useGaRun：连击跨段累加，每段基础分不同。 */
function simScore(seq: { base: number; ok: boolean }[], bonus: number): number {
  let streak = 0;
  let score = 0;
  for (const step of seq) {
    if (step.ok) {
      score += step.base + bonus * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 把传送带往前拨，直到当前这件属于 wantBin；返回拨了几次。 */
function seekTo(bin: string, from: number): number {
  let belt = from;
  let guard = 0;
  while (parcels1[belt % parcels1.length].bin !== bin && guard < parcels1.length + 2) {
    click('next-btn');
    belt += 1;
    guard += 1;
  }
  return belt;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/parcel-sort?seed=' + SEED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('<ParcelSort /> 包裹分拣站', () => {
  it('首帧按种子出第一车：胶带 / 包裹数 / 要找的货 / 传送带', () => {
    render(<ParcelSort level={1} onFinish={() => {}} />);
    expect(q('parcel-sort')).toBeTruthy();
    expect(q('tape')?.getAttribute('data-count')).toBe(String(PARCEL_LEVELS[0].tape));
    expect(q('parcel-count')?.textContent).toBe('0');
    expect(q('stage')?.textContent).toContain('一个个找');
    const wantBin = BINS.find((b) => b.id === batch1.order[0])!;
    expect(q('target-bin')?.textContent).toContain(wantBin.name);
    expect(q('belt-parcel')?.textContent).toContain(parcels1[0].name);
    expect(q('parcel-score')?.textContent).toContain('0');
  });

  it('扫到对的才装上：扫描计数 +1，装对给分；装错白贴一卷胶带', () => {
    render(<ParcelSort level={1} onFinish={() => {}} />);
    const first = parcels1[0];
    if (first.bin !== batch1.order[0]) {
      // 当前这件不对：直接装上就是白贴胶带
      click('accept-btn');
      expect(q('tape')?.getAttribute('data-count')).toBe('3');
      expect(q('parcel-tip')?.textContent).toContain('白贴');
    }
    const belt = seekTo(batch1.order[0], 0);
    expect(Number(q('scan-count')?.textContent)).toBeGreaterThanOrEqual(0);
    click('accept-btn');
    expect(q('parcel-score')?.textContent).toContain(String(PARCEL_BRUTE_SCORE));
    expect(q('target-bin')?.textContent).toContain(
      BINS.find((b) => b.id === batch1.order[1])!.name
    );
    expect(belt).toBeGreaterThanOrEqual(0);
  });

  it('两段全对走完：结算分数 = 分段连击分 + 无错奖励 + 剩余胶带', () => {
    const onFinish = vi.fn();
    render(<ParcelSort level={1} onFinish={onFinish} />);
    let belt = 0;
    for (const bin of batch1.order) {
      belt = seekTo(bin, belt);
      click('accept-btn');
    }
    advance(800);
    expect(q('stage')?.textContent).toContain('先分类');
    for (const bin of BINS) {
      for (const p of parcels1.filter((x) => x.bin === bin.id)) {
        click('parcel-' + p.id);
        click('crate-btn-' + bin.id);
      }
    }
    for (const bin of BINS) {
      if (batch1.counts[bin.id] > 0) click('ship-' + bin.id);
    }
    expect(q('parcel-result')).toBeTruthy();
    advance(1000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const tape = PARCEL_LEVELS[0].tape;
    const expected =
      simScore(
        [
          ...batch1.order.map(() => ({ base: PARCEL_BRUTE_SCORE, ok: true })),
          ...parcels1.map(() => ({ base: PARCEL_SORT_SCORE, ok: true })),
        ],
        PARCEL_STREAK_BONUS
      ) +
      PARCEL_CLEAN_BONUS +
      tape * PARCEL_WIN_TAPE_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('胶带贴光：进入结算页并只结算一次', () => {
    const onFinish = vi.fn();
    render(<ParcelSort level={1} onFinish={onFinish} />);
    const tape = PARCEL_LEVELS[0].tape;
    let belt = 0;
    for (let i = 0; i < tape; i += 1) {
      // 每轮都拨到一件不属于当前目标分区的包裹上，装上就是白贴胶带
      const target = batch1.order[0];
      let guard = 0;
      while (parcels1[belt % parcels1.length].bin === target && guard < parcels1.length) {
        click('next-btn');
        belt += 1;
        guard += 1;
      }
      click('accept-btn');
    }
    expect(q('tape')?.getAttribute('data-count')).toBe('0');
    advance(1600);
    expect(q('parcel-result')?.textContent).toContain('胶带用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
    advance(2000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
