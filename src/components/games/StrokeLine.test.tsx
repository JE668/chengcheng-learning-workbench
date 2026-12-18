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

import StrokeLine from '@/components/games/StrokeLine';
import {
  buildStrokeRun,
  STROKE_BASE_SCORE,
  STROKE_BONUS_PER_STREAK,
  STROKE_CLEAN_BONUS,
  STROKE_LEVELS,
  STROKE_NAMES,
  STROKE_WIN_INK_BONUS,
} from '@/lib/game-rules/stroke-line';

const SEED = 777;
const rounds1 = buildStrokeRun(SEED, 1);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function part(id: string) {
  fireEvent.click(q('part-' + id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** useGaRun 的计分公式：第 k 次连对得 base + bonusPerStreak*(k-1)。 */
function streakScore(n: number, base: number, bonus: number): number {
  return n * base + (bonus * n * (n - 1)) / 2;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/stroke-line?seed=' + SEED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('<StrokeLine /> 笔画装配线', () => {
  it('首帧按种子出第一块字牌：墨水/字牌数/订单台词/零件箱都在', () => {
    render(<StrokeLine level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    expect(q('stroke-line')).toBeTruthy();
    expect(q('ink')?.getAttribute('data-count')).toBe('4');
    expect(q('sign-count')?.textContent).toBe('0');
    expect(q('customer-line')?.textContent).toContain(first.word.char);
    expect(q('customer-line')?.textContent).toContain(String(first.word.strokes.length));
    expect(q('remaining')?.textContent).toBe(String(first.word.strokes.length));
    for (const s of first.word.strokes) expect(q('part-' + s)).toBeTruthy();
    expect(q('stroke-score')?.textContent).toContain('0');
  });

  it('按笔顺装第一笔：剩余画数减一，装配序列里出现这一笔', () => {
    render(<StrokeLine level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    part(first.word.strokes[0]);
    expect(q('remaining')?.textContent).toBe(String(first.word.strokes.length - 1));
    const placed = q('placed')!;
    expect(placed.textContent).toContain(STROKE_NAMES[first.word.strokes[0]]);
    expect(q('ink')?.getAttribute('data-count')).toBe('4');
    expect(q('stroke-score')?.textContent).toContain(String(STROKE_BASE_SCORE));
  });

  it('装错一笔：墨水掉一格并提示拆掉重来，剩余画数不变', () => {
    render(<StrokeLine level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    const wrong = first.parts.find((p) => p !== first.word.strokes[0])!;
    part(wrong);
    expect(q('ink')?.getAttribute('data-count')).toBe('3');
    expect(q('stroke-tip')?.textContent).toContain('不该用');
    expect(q('remaining')?.textContent).toBe(String(first.word.strokes.length));
  });

  it('一块字牌装完挂上墙，接着来下一单', () => {
    render(<StrokeLine level={1} onFinish={() => {}} />);
    const first = rounds1[0];
    for (const s of first.word.strokes) part(s);
    advance(1000);
    expect(q('sign-count')?.textContent).toBe('1');
    expect(q('sign-wall')?.textContent).toContain(first.word.char);
    expect(q('customer-line')?.textContent).toContain(rounds1[1].word.char);
    expect(q('remaining')?.textContent).toBe(String(rounds1[1].word.strokes.length));
  });

  it('三单全装对：结算一次，分数 = 连对递增 + 一次装对奖励 + 剩余墨水奖励', () => {
    const onFinish = vi.fn();
    render(<StrokeLine level={1} onFinish={onFinish} />);
    const cfg = STROKE_LEVELS[0];
    let strokes = 0;
    for (const r of rounds1) {
      for (const s of r.word.strokes) part(s);
      strokes += r.word.strokes.length;
      advance(1000);
    }
    advance(1000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(
      streakScore(strokes, STROKE_BASE_SCORE, STROKE_BONUS_PER_STREAK) +
        cfg.goal * STROKE_CLEAN_BONUS +
        cfg.ink * STROKE_WIN_INK_BONUS
    );
    expect(q('stroke-result')).toBeTruthy();
  });

  it('墨水掉光收摊：结算只来一次', () => {
    const onFinish = vi.fn();
    render(<StrokeLine level={1} onFinish={onFinish} />);
    const first = rounds1[0];
    const wrong = first.parts.find((p) => p !== first.word.strokes[0])!;
    for (let i = 0; i < 4; i++) part(wrong);
    advance(3000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(q('stroke-result')?.textContent).toContain('墨水用完');
    advance(3000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
