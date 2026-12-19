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

import ShadowClock from '@/components/games/ShadowClock';
import {
  SHADOW_BASE_SCORE,
  SHADOW_LEVELS,
  SHADOW_PERFECT_BONUS,
  SHADOW_STREAK_BONUS,
  SHADOW_WIN_CANDLE_BONUS,
  buildShadowRun,
  shadowOf,
  type ShadowRound,
} from '@/lib/game-rules/shadow-clock';

const SEED = 777;
const LV = 1;
const cfg = SHADOW_LEVELS[LV - 1];
const rounds = buildShadowRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']') as HTMLElement | null;

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*streak，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += SHADOW_BASE_SCORE + SHADOW_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 影子槽的矩形（jsdom 里默认全是 0） */
function stubSlotRect() {
  const slot = q('shadow-slot')!;
  slot.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

function dragCard(idx: number) {
  fireEvent.pointerDown(q('card-' + idx)!, { clientX: 50, clientY: 50 });
  fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
}

function tapCard(idx: number) {
  fireEvent.pointerDown(q('card-' + idx)!, { clientX: 5, clientY: 400 });
  fireEvent.pointerUp(window, { clientX: 5, clientY: 400 });
}

function answerIndex(round: ShadowRound): number {
  const a = shadowOf(round.hour);
  return round.cards.findIndex((c) => c.dir === a.dir && c.len === a.len);
}

function wrongIndex(round: ShadowRound): number {
  const a = shadowOf(round.hour);
  return round.cards.findIndex((c) => !(c.dir === a.dir && c.len === a.len));
}

describe('ShadowClock 影子时钟', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/shadow-clock?seed=' + SEED);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('开局蜡烛满、杆子底下空着，木牌上摆着影子卡', () => {
    render(<ShadowClock onFinish={vi.fn()} level={LV} />);
    stubSlotRect();

    expect(q('candle-count')!.dataset.count).toBe(String(cfg.candles));
    expect(q('clock-count')!.dataset.count).toBe('0');
    expect(q('shadow-slot')!.dataset.filled).toBe('0');
    expect(q('shadow-slot')!.textContent).toContain('影子放这里');
    expect(document.querySelectorAll('[data-testid^="card-"]').length).toBe(rounds[0].cards.length);
    expect(q('shadow-prompt')!.textContent).toContain('太阳');
    expect(q('shadow-tip')!.textContent).toContain('按住一张影子卡');
  });

  it('把对上的影子拖到杆子底下，换下一个时刻', () => {
    render(<ShadowClock onFinish={vi.fn()} level={LV} />);
    stubSlotRect();

    const idx = answerIndex(rounds[0]);
    const answer = shadowOf(rounds[0].hour);
    dragCard(idx);

    expect(q('shadow-slot')!.dataset.filled).toBe('1');
    expect(q('shadow-slot')!.dataset.dir).toBe(answer.dir);
    expect(q('shadow-slot')!.dataset.len).toBe(String(answer.len));
    expect(q('card-' + idx)!.dataset.used).toBe('1');
    expect(q('shadow-score')!.textContent).toContain(String(simScore([true]) + SHADOW_PERFECT_BONUS));
    expect(q('shadow-tip')!.textContent).toContain('对！');

    advance(900);
    advance(50);
    expect(q('clock-count')!.dataset.count).toBe('1');
    expect(q('shadow-slot')!.dataset.filled).toBe('0');
  });

  it('不方便拖时，先点影子卡再点影子槽也能放上去', () => {
    render(<ShadowClock onFinish={vi.fn()} level={LV} />);
    stubSlotRect();

    const idx = answerIndex(rounds[0]);
    tapCard(idx);
    expect(q('card-' + idx)!.dataset.selected).toBe('1');
    expect(q('shadow-tip')!.textContent).toContain('没放到杆子底下');

    fireEvent.click(q('shadow-slot')!);
    expect(q('shadow-slot')!.dataset.filled).toBe('1');
  });

  it('影子放错了吹灭一根蜡烛，卡片还在木牌上', () => {
    render(<ShadowClock onFinish={vi.fn()} level={LV} />);
    stubSlotRect();

    const idx = wrongIndex(rounds[0]);
    dragCard(idx);

    expect(q('candle-count')!.dataset.count).toBe(String(cfg.candles - 1));
    expect(q('shadow-slot')!.dataset.filled).toBe('0');
    expect(q('card-' + idx)!.dataset.used).toBe('0');
    expect(q('shadow-tip')!.textContent).toContain('不对');
  });

  it('一天的影子都对上：结算一次，分数含完美与剩烛奖励', () => {
    const onFinish = vi.fn();
    render(<ShadowClock onFinish={onFinish} level={LV} />);
    stubSlotRect();

    for (let r = 0; r < rounds.length; r += 1) {
      dragCard(answerIndex(rounds[r]));
      advance(950);
    }
    advance(1000);

    expect(q('shadow-result')!.textContent).toContain('都对上了');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(rounds.map(() => true)) + rounds.length * SHADOW_PERFECT_BONUS + cfg.candles * SHADOW_WIN_CANDLE_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('蜡烛灭完就收工，只结算一次', () => {
    const onFinish = vi.fn();
    render(<ShadowClock onFinish={onFinish} level={LV} />);
    stubSlotRect();

    const idx = wrongIndex(rounds[0]);
    for (let i = 0; i < cfg.candles; i += 1) {
      dragCard(idx);
      advance(50);
    }
    advance(1000);
    advance(1000);

    expect(q('shadow-result')!.textContent).toContain('蜡烛灭完');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
