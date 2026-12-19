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

import LiquidLayers from '@/components/games/LiquidLayers';
import {
  LIQUID_BASE_SCORE,
  LIQUID_LEVELS,
  LIQUID_PERFECT_BONUS,
  LIQUID_STREAK_BONUS,
  LIQUID_WIN_DROP_BONUS,
  buildLiquidRun,
  slotOf,
} from '@/lib/game-rules/liquid-layers';

const SEED = 777;
const LV = 1;
const cfg = LIQUID_LEVELS[LV - 1];
const rounds = buildLiquidRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += LIQUID_BASE_SCORE + LIQUID_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

const wrongSlot = (right: string) => (right === 'bottom' ? 'oil-surface' : 'bottom');

/** 把第 roundIdx 杯按正确位置全放完 */
function fillJar(roundIdx: number) {
  const round = rounds[roundIdx];
  round.objects.forEach((obj, i) => {
    click('obj-' + i);
    click('slot-' + slotOf(obj.density));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/liquid-layers?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('液体分层', () => {
  it('开局：滴管满格、第 1 杯、物体数对得上、四个停靠位置都在', () => {
    render(<LiquidLayers onFinish={() => {}} level={LV} />);
    expect(q('drop-count')!.getAttribute('data-count')).toBe(String(cfg.drops));
    expect(q('jar-count')!.getAttribute('data-count')).toBe('0');
    expect(document.querySelectorAll('[data-testid^=obj-]')).toHaveLength(cfg.perJar);
    for (const slot of ['oil-surface', 'oil-water', 'water-honey', 'bottom']) {
      expect(q('slot-' + slot)).not.toBeNull();
      expect(q('slot-' + slot)!.getAttribute('data-count')).toBe('0');
    }
    expect(q('liquid-tip')!.textContent).toContain('密度');
  });

  it('点物体再点位置：卡片收走、位置上多一个、分数加上', () => {
    render(<LiquidLayers onFinish={() => {}} level={LV} />);
    const first = rounds[0].objects[0];
    click('obj-0');
    click('slot-' + slotOf(first.density));
    expect(q('obj-0')!.getAttribute('data-placed')).toBe('1');
    expect(q('slot-' + slotOf(first.density))!.getAttribute('data-count')).toBe('1');
    expect(q('liquid-score')!.textContent).toContain(String(LIQUID_BASE_SCORE));
  });

  it('放错位置：滴管漏一格、卡片还在桌上、提示说不对', () => {
    render(<LiquidLayers onFinish={() => {}} level={LV} />);
    const right = slotOf(rounds[0].objects[0].density);
    click('obj-0');
    click('slot-' + wrongSlot(right));
    expect(q('drop-count')!.getAttribute('data-count')).toBe(String(cfg.drops - 1));
    expect(q('obj-0')!.getAttribute('data-placed')).toBe('0');
    expect(q('liquid-tip')!.textContent).toContain('不对');
  });

  it('一杯放完：给完美分，800ms 后换下一杯', () => {
    render(<LiquidLayers onFinish={() => {}} level={LV} />);
    const count = rounds[0].objects.length;
    fillJar(0);
    const expectScore = simScore(new Array(count).fill(true)) + LIQUID_PERFECT_BONUS;
    const shown = q('liquid-score')!.querySelector('.tabular-nums')!.textContent;
    expect(shown).toBe(String(expectScore));
    advance(800);
    expect(q('jar-count')!.getAttribute('data-count')).toBe('1');
    expect(q('obj-0')!.getAttribute('data-placed')).toBe('0');
  });

  it('全部放完：结算文案与总分含完美分与剩余滴管奖励', () => {
    const onFinish = vi.fn();
    render(<LiquidLayers onFinish={onFinish} level={LV} />);
    const total = rounds.reduce((n, r) => n + r.objects.length, 0);
    for (let i = 0; i < rounds.length; i += 1) {
      fillJar(i);
      advance(800);
    }
    advance(800);
    const expected =
      simScore(new Array(total).fill(true)) +
      rounds.length * LIQUID_PERFECT_BONUS +
      cfg.drops * LIQUID_WIN_DROP_BONUS;
    expect(q('liquid-result')!.textContent).toContain('杯都放好了');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(expected);
  });

  it('滴管漏光：结算说漏光了，只结算一次', () => {
    const onFinish = vi.fn();
    render(<LiquidLayers onFinish={onFinish} level={LV} />);
    const wrong = wrongSlot(slotOf(rounds[0].objects[0].density));
    for (let i = 0; i < cfg.drops; i += 1) {
      click('obj-0');
      click('slot-' + wrong);
    }
    advance(1600);
    expect(q('liquid-result')!.textContent).toContain('漏光了');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
