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
  speakEn: vi.fn(),
  speakZh: vi.fn(),
  playTts: vi.fn(() => Promise.resolve()),
  playTtsEnd: vi.fn(() => Promise.resolve()),
}));

import SentenceTrain from '@/components/games/SentenceTrain';
import {
  TRAIN_BASE_SCORE,
  TRAIN_LEVELS,
  TRAIN_PERFECT_BONUS,
  TRAIN_STREAK_BONUS,
  TRAIN_WIN_TICKET_BONUS,
  buildTrainRun,
} from '@/lib/game-rules/sentence-builder';

const SEED = 888;
const LV = 1;
const cfg = TRAIN_LEVELS[LV - 1];
const rounds = buildTrainRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*(streak-1)，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += TRAIN_BASE_SCORE + TRAIN_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 按语序取卡：返回每个词用的词卡下标（同一张卡不会用两次）。 */
function picks(round: (typeof rounds)[number]): number[] {
  const taken = new Set<number>();
  return round.sentence.en.map((w) => {
    const idx = round.rack.findIndex((c, k) => c === w && !taken.has(k));
    taken.add(idx);
    return idx;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/sentence-train?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('句子小火车 sentence-train', () => {
  it('首帧摆好空车厢与词卡架，车票数是档位配置', () => {
    render(<SentenceTrain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('ticket-count')!.getAttribute('data-count')).toBe(String(cfg.tickets));
    expect(q('sentence-count')!.getAttribute('data-count')).toBe('0');
    expect(q('hint')!.textContent).toContain(first.sentence.zh);
    expect(q('hint')!.textContent).not.toContain(first.sentence.en.join(' '));
    const cars = document.querySelectorAll('[data-testid^="car-"]');
    expect(cars).toHaveLength(first.sentence.en.length);
    for (const car of Array.from(cars)) expect(car.getAttribute('data-filled')).toBe('0');
    const tiles = document.querySelectorAll('[data-testid^="tile-"]');
    expect(tiles).toHaveLength(first.rack.length);
  });

  it('按语序挂对：车厢填满、整列完美加分，发车后换下一列', () => {
    render(<SentenceTrain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const order = picks(first);
    for (let i = 0; i < order.length; i += 1) {
      click('tile-' + order[i]);
      expect(q('car-' + i)!.getAttribute('data-filled')).toBe('1');
    }
    expect(q('train-score')!.textContent).toContain(
      String(simScore(order.map(() => true)) + TRAIN_PERFECT_BONUS)
    );
    advance(800);
    expect(q('sentence-count')!.getAttribute('data-count')).toBe('1');
    const second = rounds[1];
    expect(document.querySelectorAll('[data-testid^="car-"]')).toHaveLength(
      second.sentence.en.length
    );
    for (const car of Array.from(document.querySelectorAll('[data-testid^="car-"]'))) {
      expect(car.getAttribute('data-filled')).toBe('0');
    }
  });

  it('挂错一个词：废一张车票，车厢不变，提示这张卡放回架上', () => {
    render(<SentenceTrain onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const wrongIdx = first.rack.findIndex((c) => c !== first.sentence.en[0]);
    click('tile-' + wrongIdx);
    expect(q('ticket-count')!.getAttribute('data-count')).toBe(String(cfg.tickets - 1));
    expect(q('car-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('train-tip')!.textContent).toContain('挂错');
    const order = picks(first);
    for (let i = 0; i < order.length; i += 1) click('tile-' + order[i]);
    expect(q('car-' + (order.length - 1))!.getAttribute('data-filled')).toBe('1');
  });

  it('全部列车到站：分数 = 逐词分 + 完美分 + 剩余车票奖励，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<SentenceTrain onFinish={onFinish} level={LV} />);
    const seq: boolean[] = [];
    for (const round of rounds) {
      for (const idx of picks(round)) {
        click('tile-' + idx);
        seq.push(true);
      }
      advance(800);
    }
    expect(q('train-result')!.textContent).toContain('到站');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(seq) + rounds.length * TRAIN_PERFECT_BONUS + cfg.tickets * TRAIN_WIN_TICKET_BONUS
    );
  });

  it('车票用完：结算页出现，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<SentenceTrain onFinish={onFinish} level={LV} />);
    const first = rounds[0];
    const wrongIdx = first.rack.findIndex((c) => c !== first.sentence.en[0]);
    for (let i = 0; i < cfg.tickets; i += 1) click('tile-' + wrongIdx);
    expect(q('ticket-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('train-result')!.textContent).toContain('车票用完');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
