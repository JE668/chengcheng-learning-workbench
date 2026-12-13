import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 emoji 图片标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import CompareBalance, { makeRound, tiltDeg } from '@/components/games/CompareBalance';
import { makeRng } from '@/lib/ga-engine';

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('tiltDeg · 天平倾角纯函数', () => {
  it('相等时水平；a 大向右倾；b 大向左倾', () => {
    expect(tiltDeg(5, 5)).toBe(0);
    expect(tiltDeg(10, 5)).toBeGreaterThan(0);
    expect(tiltDeg(5, 10)).toBeLessThan(0);
  });

  it('差值越大越斜，封顶 ±18°', () => {
    expect(tiltDeg(100, 1)).toBe(18);
    expect(tiltDeg(1, 100)).toBe(-18);
    // 单调性
    expect(tiltDeg(50, 10)).toBeGreaterThan(tiltDeg(20, 10));
  });
});

describe('makeRound · 出题规则', () => {
  it('答案与 a/b 一致，choices 是三者全排列', () => {
    const rng = makeRng(3);
    for (let i = 0; i < 100; i++) {
      const r = makeRound(rng, 2);
      const expectAns = r.a > r.b ? '>' : r.a < r.b ? '<' : '=';
      expect(r.answer).toBe(expectAns);
      expect([...r.choices].sort()).toEqual(['<', '=', '>'].sort());
      expect(r.a).toBeGreaterThanOrEqual(1);
      expect(r.a).toBeLessThanOrEqual(50);
    }
  });

  it('档位越高范围越大', () => {
    const rng = makeRng(11);
    for (let i = 0; i < 60; i++) {
      expect(makeRound(rng, 3).a).toBeLessThanOrEqual(100);
      expect(makeRound(rng, 1).a).toBeLessThanOrEqual(20);
    }
  });
});

describe('<CompareBalance /> 组件', () => {
  it('首帧出题、显示两个数字与三个符号按钮', () => {
    window.history.replaceState({}, '', '/games/compare-balance?seed=7');
    const { container } = render(<CompareBalance level={1} onFinish={() => {}} />);
    const btns = Array.from(container.querySelectorAll('button')) as HTMLButtonElement[];
    expect(btns.length).toBe(3);
    expect(btns.map((b) => b.textContent).sort()).toEqual(['<', '=', '>'].sort());
  });

  it('点击符号后进入下一题（题号推进）', () => {
    window.history.replaceState({}, '', '/games/compare-balance?seed=7');
    const { container } = render(<CompareBalance level={1} onFinish={() => {}} />);
    const before = container.textContent;
    fireEvent.click(container.querySelector('button')!);
    const after = container.textContent;
    expect(after).not.toBe(before);
  });

  it('答对累计 12 题后触发 onFinish', () => {
    window.history.replaceState({}, '', '/games/compare-balance?seed=7');
    let finished = -1;
    const { container } = render(<CompareBalance level={1} onFinish={(s) => (finished = s)} />);
    // 全部点第一个按钮：有些对有些错，但 12 题后必须结算
    for (let i = 0; i < 12; i++) {
      const btn = container.querySelector('button');
      if (btn) fireEvent.click(btn);
    }
    expect(finished).toBeGreaterThanOrEqual(0);
  });
});
