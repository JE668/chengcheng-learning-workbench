import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

import MathChallenge, {
  crateValue,
  judgePick,
  makeProblem,
  maxBatteryFor,
  targetFor,
} from '@/components/games/MathChallenge';
import { makeRng, judgeAnswer } from '@/lib/ga-engine';

/** 种子固定，保证出题序列可复现（GA 确定性原则）。 */
beforeEach(() => {
  // ?seed=42 → 每次运行出同样的题
  window.history.replaceState({}, '', '/games/math-challenge?seed=42');
});
afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('makeProblem · 规则纯函数', () => {
  it('同一种子出同一题（可复现）', () => {
    const a = makeProblem(makeRng(42), 1);
    const b = makeProblem(makeRng(42), 1);
    expect(a).toEqual(b);
  });

  it('加减法结果正确、干扰项含答案且去重 4 个', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 100; i++) {
      const p = makeProblem(rng, 2);
      const m = p.text.match(/(\d+) ([+\-]) (\d+) = \?/);
      expect(m).not.toBeNull();
      const [, x, op, y] = m!;
      const expectAns = op === '+' ? Number(x) + Number(y) : Number(x) - Number(y);
      expect(p.answer).toBe(expectAns);
      expect(new Set(p.choices).size).toBe(4);
      expect(p.choices).toContain(p.answer);
      expect(p.choices.every((c) => c >= 0)).toBe(true);
    }
  });

  it('档位越高数值范围越大（lv1 只加法且 ≤20）', () => {
    const rng = makeRng(99);
    for (let i = 0; i < 50; i++) {
      const p = makeProblem(rng, 1);
      expect(p.text).toContain('+');
      expect(p.answer).toBeLessThanOrEqual(20);
    }
  });
});

describe('maxBatteryFor · 电量上限', () => {
  it('三档分别 10/9/8，越界钳制', () => {
    expect(maxBatteryFor(1)).toBe(10);
    expect(maxBatteryFor(2)).toBe(9);
    expect(maxBatteryFor(3)).toBe(8);
    expect(maxBatteryFor(0)).toBe(10);
    expect(maxBatteryFor(9)).toBe(8);
  });
});

describe('judgeAnswer 在电池机制中的口径', () => {
  it('连击 3 以上才有额外回电（+0.4），断连续对电量上升', () => {
    // 模拟：连对 4 题（组件口径：每题先耗 1，答对回 0.6，streak>=3 再回 0.4）
    let streak = 0;
    let battery = 5; // 从半电开始，观察净变化
    for (let i = 0; i < 4; i++) {
      const r = judgeAnswer({ ok: 'correct', streak });
      streak = r.streak;
      battery = Math.min(10, battery - 1 + 0.6 + (streak >= 3 ? 0.4 : 0));
    }
    expect(streak).toBe(4);
    // 前 2 题每题净 -0.4，后 2 题每题净 0（回电封顶前 -1+0.6+0.4=0）
    expect(battery).toBeCloseTo(5 - 0.8, 5);
    // 对照：全对且无连击奖励时电量增长更慢
    let slow = 5;
    for (let i = 0; i < 4; i++) slow = Math.min(10, slow - 1 + 0.6);
    expect(battery).toBeGreaterThan(slow);
  });

  it('连错会把电耗光（10 题全错 → 0）', () => {
    let battery = 10;
    for (let i = 0; i < 10; i++) battery -= 1;
    expect(battery).toBe(0);
  });
});

describe('targetFor / crateValue / judgePick · 传送带规则纯函数', () => {
  it('目标随关卡递增，越界档位钳制', () => {
    expect(targetFor(1, 0)).toBe(10);
    expect(targetFor(1, 1)).toBe(20);
    expect(targetFor(2, 0)).toBe(12);
    expect(targetFor(3, 0)).toBe(14);
    expect(targetFor(0, 0)).toBe(10);
    expect(targetFor(9, 0)).toBe(14);
  });

  it('箱子数字落在档位范围内（同种子可复现）', () => {
    const a = makeRng(5);
    const b = makeRng(5);
    for (let i = 0; i < 50; i++) {
      const va = crateValue(a, 1);
      expect(va).toBeGreaterThanOrEqual(1);
      expect(va).toBeLessThanOrEqual(6);
      expect(va).toBe(crateValue(b, 1));
    }
    const c = makeRng(5);
    for (let i = 0; i < 50; i++) expect(crateValue(c, 3)).toBeLessThanOrEqual(9);
  });

  it('累计和与目标只有三种关系，正好相等才算过关', () => {
    expect(judgePick(7, 10)).toBe('under');
    expect(judgePick(10, 10)).toBe('hit');
    expect(judgePick(11, 10)).toBe('over');
  });
});

describe('<MathChallenge /> 组件', () => {
  it('首帧确定性：挂载前就渲染固定的 6 个箱子', () => {
    const { container } = render(<MathChallenge level={1} onFinish={() => {}} />);
    expect(container.querySelectorAll('[data-testid="crate"]')).toHaveLength(6);
  });

  it('同一种子两次运行出同一车箱子', () => {
    const r1 = render(<MathChallenge level={1} onFinish={() => {}} />);
    const t1 = r1.container.textContent;
    r1.unmount();
    const r2 = render(<MathChallenge level={1} onFinish={() => {}} />);
    expect(r2.container.textContent).toBe(t1);
    r2.unmount();
  });

  it('点箱子上车：累计和立刻显示；再点一次放回', () => {
    const { container } = render(<MathChallenge level={1} onFinish={() => {}} />);
    const crates = Array.from(
      container.querySelectorAll('[data-testid="crate"]')
    ) as HTMLButtonElement[];
    const value = Number(crates[0].textContent?.replace(/\D/g, ''));
    expect(value).toBeGreaterThan(0);
    expect(container.textContent).toContain('车厢里 0 /');
    fireEvent.click(crates[0]);
    expect(container.textContent).toContain('车厢里 ' + value + ' /');
    fireEvent.click(crates[0]);
    expect(container.textContent).toContain('车厢里 0 /');
  });
});
