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

import MakeTen from '@/components/games/MakeTen';
import { makeRng } from '@/lib/ga-engine';
import { makeProblem, Q, LEVEL_TIME } from '@/lib/game-rules/make-ten';

const SEED = 777;
const LV = 1;
const QS: Q[] = (() => {
  const rng = makeRng(SEED);
  return Array.from({ length: 12 }, () => makeProblem(rng, LV));
})();

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');

/** 把拨号盘拨到 value 并确认：刻度按数值升序排，dial-tick-i 的 i 是升序下标。 */
function solve(problem: Q, value: number) {
  const sorted = [...problem.choices].map(Number).sort((a, b) => a - b);
  const i = sorted.indexOf(value);
  expect(i).toBeGreaterThanOrEqual(0);
  fireEvent.click(q('dial-tick-' + i)!);
  expect(text('dial-value')).toBe(String(value));
  fireEvent.click(q('dial-confirm')!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/make-ten?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('十格阵魔法屋 make-ten', () => {
  it('首帧就位：第一题来自 URL 种子，十格阵、题型与四个刻度都在', () => {
    render(<MakeTen onFinish={vi.fn()} level={LV} />);
    expect(q('make-ten')).not.toBeNull();
    expect(count('mt-round')).toBe('0');
    expect(text('mt-round')).toContain('第 1 题');
    expect(text('mt-kind')).toBe('凑十法');
    expect(text('mt-hint')).toContain('凑成 10');
    expect(text('mt-problem')).toBe(QS[0].text);
    expect(q('mt-frame-0')!.getAttribute('data-filled')).toBe(String(QS[0].frames[0]));
    expect(q('mt-frame-0')!.getAttribute('data-total')).toBe('10');
    expect(q('mt-frame-0')!.querySelectorAll('[data-on="1"]').length).toBe(QS[0].frames[0]);
    expect(q('mt-frame-0')!.querySelectorAll('[data-on="0"]').length).toBe(10 - QS[0].frames[0]);
    expect(document.querySelectorAll('[data-testid^="dial-tick-"]').length).toBe(4);
    const sorted = [...QS[0].choices].sort((a, b) => a - b);
    expect(text('dial-value')).toBe(String(sorted[1]));
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain(LEVEL_TIME[LV - 1] + 's');
    expect(q('mt-feedback')).toBeNull();
  });

  it('拨对答案：答对了 +10，电量 10 → 9.5，换下一题且拨号盘复位', () => {
    const onFinish = vi.fn();
    render(<MakeTen onFinish={onFinish} level={LV} />);
    solve(QS[0], QS[0].answer);
    expect(text('mt-problem')).toBe(QS[1].text);
    expect(count('mt-round')).toBe('1');
    expect(text('mt-round')).toContain('第 2 题');
    expect(q('mt-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('mt-feedback')).toContain('答对了');
    expect(text('mt-pop')).toBe('+10');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(onFinish).not.toHaveBeenCalled();
    const nextSorted = [...QS[1].choices].sort((a, b) => a - b);
    expect(text('dial-value')).toBe(String(nextSorted[1]));
  });

  it('连对三题：10 / 15 / 20 累加 45 分，第三题起回电翻倍只掉一格', () => {
    render(<MakeTen onFinish={vi.fn()} level={LV} />);
    for (let i = 0; i < 3; i += 1) solve(QS[i], QS[i].answer);
    expect(text('mt-problem')).toBe(QS[3].text);
    expect(q('ga-score')!.textContent).toContain('积分 45');
    expect(q('ga-score')!.textContent).toContain('🔥x3');
    expect(text('mt-pop')).toBe('+20');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(count('mt-round')).toBe('3');
  });

  it('拨错：立刻报出正确答案、不加分、耗 1 格电、照常换到下一题', () => {
    render(<MakeTen onFinish={vi.fn()} level={LV} />);
    const wrong = QS[0].choices.find((c) => c !== QS[0].answer)!;
    solve(QS[0], wrong);
    expect(text('mt-problem')).toBe(QS[1].text);
    expect(count('mt-round')).toBe('1');
    expect(q('mt-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('mt-feedback')).toContain('正确答案是 ' + QS[0].answer);
    expect(q('mt-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('⚡');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
  });

  it('连续拨错十题电量耗尽：结算一次、锁定机关、亮起没电提示', () => {
    const onFinish = vi.fn();
    render(<MakeTen onFinish={onFinish} level={LV} />);
    for (let i = 0; i < 10; i += 1) {
      const wrong = QS[i].choices.find((c) => c !== QS[i].answer)!;
      solve(QS[i], wrong);
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('mt-low')).not.toBeNull();
    expect((q('dial-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('倒计时到点自动结算：79 秒还在跑，80 秒结算一次并带上已得分', () => {
    const onFinish = vi.fn();
    render(<MakeTen onFinish={onFinish} level={LV} />);
    solve(QS[0], QS[0].answer);
    act(() => {
      vi.advanceTimersByTime((LEVEL_TIME[LV - 1] - 1) * 1000);
    });
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    expect((q('dial-confirm') as HTMLButtonElement).disabled).toBe(true);
  });
});
