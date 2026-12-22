import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import AngleMagic from '@/components/games/AngleMagic';
import { makeRng } from '@/lib/ga-engine';
import { ROUNDS, TOL, makeRounds } from '@/lib/game-rules/angle-magic';

const SEED = 777;
const LV = 1;
const TARGETS = makeRounds(makeRng(SEED), ROUNDS[LV]).map((r) => r.target);
const TOL1 = TOL[LV];

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');
const angleNow = () => Number(q('protractor')!.getAttribute('data-angle'));

/** 用 ±10 / ±1 微调按钮把指针拨到目标角度（jsdom 没有真实坐标，拖拽交给 e2e）。 */
function aim(target: number) {
  let guard = 0;
  while (angleNow() !== target && guard < 80) {
    guard += 1;
    const cur = angleNow();
    const d = target - cur;
    const btn =
      d >= 10 && cur + 10 <= 180
        ? 'protractor-inc10'
        : d <= -10 && cur - 10 >= 0
          ? 'protractor-dec10'
          : d > 0
            ? 'protractor-inc'
            : 'protractor-dec';
    fireEvent.click(q(btn)!);
  }
  expect(angleNow()).toBe(target);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/angle-magic?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('角度魔法 angle-magic', () => {
  it('首帧就位：靶角度来自 URL 种子，第 1 / 5 箭，指针竖在 90°，电量 10', () => {
    render(<AngleMagic onFinish={vi.fn()} level={LV} />);
    expect(q('angle-magic')).not.toBeNull();
    expect(count('angle-round')).toBe('0');
    expect(text('angle-round')).toContain('第 1 / 5 箭');
    expect(text('angle-target')).toBe('目标角度：' + TARGETS[0] + '°');
    expect(angleNow()).toBe(90);
    expect(text('protractor-readout')).toBe('90°');
    expect((q('angle-shoot') as HTMLButtonElement).disabled).toBe(false);
    expect(q('angle-feedback')).toBeNull();
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain('1/5');
  });

  it('正中靶心：差 0° 神准 +30（10 基础 + 20 精度），电量 10 → 9.5，进入第 2 箭指针回 90°', () => {
    render(<AngleMagic onFinish={vi.fn()} level={LV} />);
    aim(TARGETS[0]);
    expect(text('protractor-readout')).toBe(TARGETS[0] + '°');
    fireEvent.click(q('angle-shoot')!);
    expect(text('angle-target')).toBe('目标角度：' + TARGETS[1] + '°');
    expect(count('angle-round')).toBe('1');
    expect(text('angle-round')).toContain('第 2 / 5 箭');
    expect(q('angle-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('angle-feedback')).toContain('差 0°');
    expect(text('angle-feedback')).toContain('神准');
    expect(text('angle-pop')).toBe('+30');
    expect(q('ga-score')!.textContent).toContain('积分 30');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(angleNow()).toBe(90);
    expect((q('angle-shoot') as HTMLButtonElement).disabled).toBe(false);
  });

  it('差 7°：命中但只给基础 10 + 精度 10 = +20，评价很准', () => {
    render(<AngleMagic onFinish={vi.fn()} level={LV} />);
    aim(TARGETS[0] + 7);
    fireEvent.click(q('angle-shoot')!);
    expect(q('angle-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('angle-feedback')).toContain('差 7°');
    expect(text('angle-feedback')).toContain('很准');
    expect(text('angle-pop')).toBe('+20');
    expect(q('ga-score')!.textContent).toContain('积分 20');
    expect(q('ga-battery')!.textContent).toContain('9.5');
  });

  it('射偏 40°：未命中、不加分不出气泡、只耗 1 格电（10 → 9），照常换下一箭', () => {
    render(<AngleMagic onFinish={vi.fn()} level={LV} />);
    const bad = TARGETS[0] + 40 <= 180 ? TARGETS[0] + 40 : TARGETS[0] - 40;
    aim(bad);
    expect(Math.abs(bad - TARGETS[0])).toBeGreaterThan(TOL1.ok);
    fireEvent.click(q('angle-shoot')!);
    expect(q('angle-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('angle-feedback')).toContain('差 40°');
    expect(text('angle-feedback')).toContain('再近一点');
    expect(q('angle-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('⚡');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
    expect(count('angle-round')).toBe('1');
  });

  it('五箭全中：连击 10/15/20/25/30 + 每箭精度 20 = 200 分，结算一次并锁死机关', () => {
    const onFinish = vi.fn();
    render(<AngleMagic onFinish={onFinish} level={LV} />);
    for (let i = 0; i < TARGETS.length; i += 1) {
      aim(TARGETS[i]);
      fireEvent.click(q('angle-shoot')!);
      if (i < TARGETS.length - 1) expect(onFinish).not.toHaveBeenCalled();
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(200);
    expect(text('angle-pop')).toBe('+50');
    expect(q('ga-score')!.textContent).toContain('积分 200');
    expect((q('angle-shoot') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(q('angle-shoot')!);
    fireEvent.click(q('protractor-inc')!);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(angleNow()).toBe(TARGETS[TARGETS.length - 1]);
  });
});
