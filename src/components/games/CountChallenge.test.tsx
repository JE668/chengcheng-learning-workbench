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

import CountChallenge from '@/components/games/CountChallenge';
import { makeRng } from '@/lib/ga-engine';
import { makeRound, TIME } from '@/lib/game-rules/count-challenge';

const SEED = 777;
const LV = 1;
type R = { type: 'count' | 'skip'; count: number; prompt: string; seq?: number[] };

/** 按考点序列（每题答对/答错）推进规则层，得到这一局会依次出现的题。 */
function plan(oks: boolean[], seed: number = SEED): R[] {
  const rng = makeRng(seed);
  let ls = LV * 3;
  const out: R[] = [];
  for (const ok of oks) {
    out.push(makeRound(rng, ls) as R);
    ls = Math.min(9, ok ? ls + 1 : ls);
  }
  return out;
}

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');

/** 数数题：点亮 n 颗星再确认。 */
function countStars(n: number) {
  for (let i = 0; i < n; i += 1)
    fireEvent.click(q('count-star-' + i + '-btn') ?? q('count-star-' + i)!);
  fireEvent.click(q('count-confirm')!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/count-challenge?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('数数挑战 count-challenge', () => {
  it('首帧就位：第 1 / 10 题、一个一个数、9 颗星星与数数机关都在', () => {
    const r0 = plan([true])[0];
    render(<CountChallenge onFinish={vi.fn()} level={LV} />);
    expect(q('count-challenge')).not.toBeNull();
    expect(count('cc-round')).toBe('0');
    expect(text('cc-round')).toContain('第 1 / 10 题');
    expect(text('cc-kind')).toBe('一个一个数');
    expect(text('cc-prompt')).toBe(r0.prompt);
    expect(q('count-board')).not.toBeNull();
    expect(q('count-star-' + (r0.count - 1))).not.toBeNull();
    expect(q('count-star-' + r0.count)).toBeNull();
    expect(q('cc-feedback')).toBeNull();
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain(TIME[LV] + 's');
  });

  it('数对 9 颗星：立刻 +10 并回电，第 2 题换成跳数输入框', () => {
    const rs = plan([true, true]);
    const onFinish = vi.fn();
    render(<CountChallenge onFinish={onFinish} level={LV} />);
    countStars(rs[0].count);
    expect(q('cc-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('cc-feedback')).toContain('答对了');
    expect(text('cc-pop')).toBe('+10');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(count('cc-round')).toBe('1');
    expect(text('cc-kind')).toBe('跳着数');
    expect(text('cc-prompt')).toBe(rs[1].prompt);
    expect(q('cc-input')).not.toBeNull();
    expect(text('cc-seq')).toContain('?');
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('跳数题填对：连击第 2 题 +15，积分 25，电量 9', () => {
    const rs = plan([true, true, true]);
    render(<CountChallenge onFinish={vi.fn()} level={LV} />);
    countStars(rs[0].count);
    fireEvent.change(q('cc-input')!, { target: { value: String(rs[1].count) } });
    fireEvent.click(q('cc-submit')!);
    expect(q('cc-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('cc-pop')).toBe('+15');
    expect(q('ga-score')!.textContent).toContain('积分 25');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(count('cc-round')).toBe('2');
    expect(text('cc-prompt')).toBe(rs[2].prompt);
    expect((q('cc-input') as HTMLInputElement).value).toBe('');
  });

  it('数错也回显：报出正确答案、不加分、耗 1 格电，同一档再来一题', () => {
    const rs = plan([false, true, false]);
    render(<CountChallenge onFinish={vi.fn()} level={LV} />);
    expect(rs[1].count).toBe(1);
    countStars(1);
    expect(q('cc-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('cc-feedback')).toContain('正确答案是 ' + rs[0].count);
    expect(q('cc-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
    expect(count('cc-round')).toBe('1');
    expect(text('cc-kind')).toBe('一个一个数');
    expect(text('cc-prompt')).toBe(rs[1].prompt);
    // 第 2 题只有 1 颗星：数对了升到跳数档，后面才轮到填数字
    countStars(1);
    expect(q('cc-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('8.5');
    expect(count('cc-round')).toBe('2');
    expect(text('cc-kind')).toBe('跳着数');
    expect(text('cc-prompt')).toBe(rs[2].prompt);
    // 跳数题填错：报出这一题的正确答案，分数不动、再耗 1 格电
    fireEvent.change(q('cc-input')!, { target: { value: '999' } });
    fireEvent.click(q('cc-submit')!);
    expect(q('cc-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('cc-feedback')).toContain('正确答案是 ' + rs[2].count);
    expect(q('cc-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('7.5');
    expect(count('cc-round')).toBe('3');
  });

  it('连续数错十题电量耗尽：结算一次得 0 分、数数机关锁定', () => {
    // 换一个前 10 题都至少 3 颗星的种子：只需点 1 颗星确认，每题必错。
    window.history.replaceState({}, '', '/games/count-challenge?seed=501');
    const rs = plan(new Array(10).fill(false), 501);
    const onFinish = vi.fn();
    render(<CountChallenge onFinish={onFinish} level={LV} />);
    rs.forEach((r, i) => {
      expect(r.type).toBe('count');
      countStars(1);
      if (i < rs.length - 1) {
        // 答错不升级：后面仍然是数数题
        expect(count('cc-round')).toBe(String(i + 1));
      }
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('cc-low')).not.toBeNull();
    expect((q('count-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('倒计时到点自动结算：100 秒到点结算一次并带上已得分', () => {
    const rs = plan([true, true]);
    const onFinish = vi.fn();
    render(<CountChallenge onFinish={onFinish} level={LV} />);
    countStars(rs[0].count);
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime((TIME[LV] - 1) * 1000);
    });
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    expect((q('cc-input') as HTMLInputElement).disabled).toBe(true);
  });
});
