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
vi.mock('@/lib/speak', () => ({
  speakPinyin: vi.fn(),
  speakEn: vi.fn(),
  speakZh: vi.fn(),
  playTts: vi.fn(),
  playTtsEnd: vi.fn(),
}));

import WordChain from '@/components/games/WordChain';
import { speakZh } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { makeQuestion, LEVEL_TIME, Q, lastChar } from '@/lib/game-rules/word-chain';

const SEED = 777;
const LV = 1;

/** URL 种子下依次会出的题（与组件一样，用上一题的题面接下去）。 */
function plan(n: number): Q[] {
  const rng = makeRng(SEED);
  const out: Q[] = [];
  let prev: string | undefined;
  for (let i = 0; i < n; i += 1) {
    const q = makeQuestion(rng, prev);
    out.push(q);
    prev = q.prompt;
  }
  return out;
}

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');

/** 在接龙挂钩的字块里点一个字挂上去。 */
function hang(ch: string) {
  const btn = Array.from(document.querySelectorAll('[data-testid^="hook-char-"]')).find(
    (el) => el.getAttribute('data-letter') === ch
  ) as HTMLElement | undefined;
  expect(btn).toBeTruthy();
  fireEvent.click(btn!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/word-chain?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('词语接龙 word-chain', () => {
  it('首帧就位：第 1 题、接「里」、题面心里与 4 个字块都在', () => {
    const r = plan(1)[0];
    render(<WordChain onFinish={vi.fn()} level={LV} />);
    expect(q('word-chain')).not.toBeNull();
    expect(count('wc-round')).toBe('0');
    expect(text('wc-round')).toContain('第 1 题');
    expect(text('wc-kind')).toBe('接「' + lastChar(r.prompt) + '」');
    expect(text('wc-head')).toBe('里');
    expect(text('wc-prompt')).toBe('心里');
    expect(q('char-hook')).not.toBeNull();
    expect(q('hook-slot')!.getAttribute('data-filled')).toBe('0');
    expect(document.querySelectorAll('[data-testid^="hook-char-"]').length).toBe(4);
    expect(q('wc-feedback')).toBeNull();
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain(LEVEL_TIME[LV - 1] + 's');
    expect(speakZh).toHaveBeenCalledWith('心里', 0.8);
  });

  it('挂钩挂上「面」接出里面：+10 回电，0.95 秒后换到下一题', () => {
    const rs = plan(2);
    const onFinish = vi.fn();
    render(<WordChain onFinish={onFinish} level={LV} />);
    hang(rs[0].correct.slice(1));
    expect(text('hook-slot')).toBe('面');
    expect(q('hook-slot')!.getAttribute('data-filled')).toBe('1');
    expect(q('wc-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('wc-feedback')).toContain('接对了');
    expect(text('wc-pop')).toBe('+10');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(
      (document.querySelector('[data-testid^="hook-char-"]') as HTMLButtonElement).disabled
    ).toBe(true);
    // 反馈还没走完时题面不变
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(text('wc-prompt')).toBe('心里');
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(text('wc-prompt')).toBe(rs[1].prompt);
    expect(count('wc-round')).toBe('1');
    expect(q('wc-feedback')).toBeNull();
    expect(q('hook-slot')!.getAttribute('data-filled')).toBe('0');
    expect(speakZh).toHaveBeenCalledWith(rs[1].prompt, 0.8);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('连对两题：第二题 +15，积分 25，电量 9', () => {
    const rs = plan(2);
    render(<WordChain onFinish={vi.fn()} level={LV} />);
    hang(rs[0].correct.slice(1));
    act(() => {
      vi.advanceTimersByTime(950);
    });
    hang(rs[1].correct.slice(1));
    expect(text('wc-pop')).toBe('+15');
    expect(q('ga-score')!.textContent).toContain('积分 25');
    expect(q('ga-battery')!.textContent).toContain('9');
  });

  it('挂错字：报出正确接龙「里面」、不加分、耗 1 格电，之后换题挂钩复位', () => {
    const rs = plan(2);
    render(<WordChain onFinish={vi.fn()} level={LV} />);
    const right = rs[0].correct.slice(1);
    // 字块池是洗过牌的：挑当前挂在台面上的任意一个错字
    const wrongBtn = Array.from(document.querySelectorAll('[data-testid^="hook-char-"]')).find(
      (el) => el.getAttribute('data-letter') !== right
    ) as HTMLElement;
    expect(wrongBtn).toBeTruthy();
    fireEvent.click(wrongBtn);
    expect(q('wc-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('wc-feedback')).toContain('正确接龙：' + rs[0].correct);
    expect(q('wc-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
    act(() => {
      vi.advanceTimersByTime(950);
    });
    expect(text('wc-prompt')).toBe(rs[1].prompt);
    expect(q('wc-feedback')).toBeNull();
    expect(q('hook-slot')!.getAttribute('data-filled')).toBe('0');
  });

  it('倒计时到点自动结算：79 秒还在跑，80 秒结算一次并带上已得分', () => {
    const rs = plan(2);
    const onFinish = vi.fn();
    render(<WordChain onFinish={onFinish} level={LV} />);
    hang(rs[0].correct.slice(1));
    act(() => {
      vi.advanceTimersByTime((LEVEL_TIME[LV - 1] - 1) * 1000);
    });
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    expect(
      (document.querySelector('button[data-testid^="hook-char-"]') as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
