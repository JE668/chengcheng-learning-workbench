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

import LetterAdventure from '@/components/games/LetterAdventure';
import { makeRng } from '@/lib/ga-engine';
import { makeRound, MODE, TOTAL, TIME, Round } from '@/lib/game-rules/letter-adventure';

const SEED = 777;
const LV = 1;

/** URL 种子下依次会出的题。 */
function plan(n: number): Round[] {
  const rng = makeRng(SEED);
  return Array.from({ length: n }, () => makeRound(rng, MODE[LV]));
}

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');

/** 在字母转盘上找到指定字母，点中再确认。 */
function choose(letter: string) {
  const btn = Array.from(document.querySelectorAll('[data-testid^="wheel-letter-"]')).find(
    (el) => el.getAttribute('data-letter') === letter
  ) as HTMLElement | undefined;
  expect(btn).toBeTruthy();
  fireEvent.click(btn!);
  expect(q('wheel-current')!.getAttribute('data-letter')).toBe(letter);
  fireEvent.click(q('wheel-confirm')!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/letter-adventure?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('字母大冒险 letter-adventure', () => {
  it('首帧就位：第 1 / 12 题、大写字母、P Q ? S T 与字母转盘都在', () => {
    const r = plan(1)[0];
    render(<LetterAdventure onFinish={vi.fn()} level={LV} />);
    expect(q('letter-adventure')).not.toBeNull();
    expect(count('la-round')).toBe('0');
    expect(text('la-round')).toContain('第 1 / 12 题');
    expect(text('la-kind')).toBe('大写字母');
    expect(q('la-seq')!.querySelectorAll('[data-testid^="la-cell-"]').length).toBe(r.seq.length);
    expect(q('la-cell-2')!.getAttribute('data-hidden')).toBe('1');
    expect(text('la-cell-2')).toBe('?');
    expect(text('la-cell-1')).toBe(r.seq[1]);
    expect(q('letter-wheel')).not.toBeNull();
    expect(q('wheel-current')!.getAttribute('data-letter')).toBe('A');
    expect(q('la-feedback')).toBeNull();
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain(TIME[LV] + 's');
  });

  it('转盘拨到 R 确认：答对了 +10、电量 9.5、换下一题且转盘指针回到 A', () => {
    const rs = plan(2);
    const onFinish = vi.fn();
    render(<LetterAdventure onFinish={onFinish} level={LV} />);
    choose(rs[0].answer);
    expect(q('la-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('la-feedback')).toContain('答对了');
    expect(text('la-pop')).toBe('+10');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(count('la-round')).toBe('1');
    expect(text('la-cell-1')).toBe(rs[1].seq[1]);
    expect(text('la-cell-2')).toBe('?');
    expect(q('wheel-current')!.getAttribute('data-letter')).toBe('A');
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('选错字母：报出正确答案、不加分、耗 1 格电、照常换下一题', () => {
    const rs = plan(2);
    render(<LetterAdventure onFinish={vi.fn()} level={LV} />);
    const wrong = rs[0].answer === 'A' ? 'B' : 'A';
    choose(wrong);
    expect(q('la-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('la-feedback')).toContain('正确答案是 ' + rs[0].answer);
    expect(q('la-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
    expect(count('la-round')).toBe('1');
    expect(text('la-cell-1')).toBe(rs[1].seq[1]);
  });

  it('十二题全对通关：连击分 450 + 剩余 90 秒，一次结算 540 分', () => {
    const rs = plan(TOTAL[LV]);
    const onFinish = vi.fn();
    render(<LetterAdventure onFinish={onFinish} level={LV} />);
    rs.forEach((r, i) => {
      choose(r.answer);
      if (i < rs.length - 1) expect(count('la-round')).toBe(String(i + 1));
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(540);
    expect((q('wheel-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('连续选错十题电量耗尽：结算一次得 0 分、转盘锁定并亮起没电提示', () => {
    const rs = plan(12);
    const onFinish = vi.fn();
    render(<LetterAdventure onFinish={onFinish} level={LV} />);
    for (let i = 0; i < 10; i += 1) {
      choose(rs[i].answer === 'A' ? 'B' : 'A');
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('la-low')).not.toBeNull();
    expect(count('la-round')).toBe('10');
    expect((q('wheel-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('倒计时到点自动结算：89 秒还在跑，90 秒结算一次并带上已得分', () => {
    const rs = plan(1);
    const onFinish = vi.fn();
    render(<LetterAdventure onFinish={onFinish} level={LV} />);
    choose(rs[0].answer);
    act(() => {
      vi.advanceTimersByTime((TIME[LV] - 1) * 1000);
    });
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    expect((q('wheel-confirm') as HTMLButtonElement).disabled).toBe(true);
  });
});
