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

import PinyinEliminate from '@/components/games/PinyinEliminate';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { makeRng } from '@/lib/ga-engine';
import { PAIRS, TIME, BATTERY, Card, makeDeck } from '@/lib/game-rules/pinyin-eliminate';

const SEED = 777;
const LV = 1;
const DECK: Card[] = makeDeck(makeRng(SEED), LV);
const PAIR_COUNT = PAIRS[LV];
const PAIRS_IDX: [number, number][] = (() => {
  const used = new Set<number>();
  const out: [number, number][] = [];
  DECK.forEach((c, i) => {
    if (used.has(i)) return;
    const j = DECK.findIndex((d, k) => k !== i && d.text === c.text);
    used.add(i);
    used.add(j);
    out.push([i, j]);
  });
  return out;
})();
const MISMATCH: [number, number] = (() => {
  for (let i = 0; i < DECK.length; i += 1) {
    for (let j = i + 1; j < DECK.length; j += 1) {
      if (DECK[i].text !== DECK[j].text) return [i, j];
    }
  }
  throw new Error('no mismatch pair');
})();

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/pinyin-eliminate?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('拼音消消乐 · 拼音翻翻乐 pinyin-eliminate', () => {
  it('首帧就位：12 张牌全部扣着、6 对进度、电量 10 与 90 秒都摆好', () => {
    render(<PinyinEliminate onFinish={vi.fn()} level={LV} />);
    expect(DECK.length).toBe(PAIR_COUNT * 2);
    for (let i = 0; i < DECK.length; i += 1) {
      const card = q('pe-card-' + i)!;
      expect(card.getAttribute('data-state')).toBe('down');
      expect(card.getAttribute('data-shake')).toBe('0');
      expect(card.textContent).toBe('?');
    }
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe('0');
    expect(q('pe-pairs')!.textContent).toContain('0 / ' + PAIR_COUNT);
    expect(q('pe-battery')!.getAttribute('data-count')).toBe(String(BATTERY));
    for (let k = 0; k < PAIR_COUNT; k += 1) {
      expect(q('pe-pip-' + k)!.getAttribute('data-lit')).toBe('0');
    }
    expect(q('ga-hud')!.textContent).toContain(TIME[LV] + 's');
    expect(q('pe-tip')).toBeNull();
  });

  it('翻开一对同音节：先亮牌再 0.5 秒转成配对绿牌，进度 +1、报分', () => {
    render(<PinyinEliminate onFinish={vi.fn()} level={LV} />);
    const [a, b] = PAIRS_IDX[0];
    const text = DECK[a].text;
    click('pe-card-' + a);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-card-' + a)!.textContent).toContain(text);
    expect(q('pe-tip')).toBeNull();
    click('pe-card-' + b);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-card-' + b)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-tip')!.textContent).toContain('配对成功');
    expect(q('pe-tip')!.textContent).toContain(text);
    expect(q('pe-pop')!.textContent).toContain('+10');
    expect(sfxCorrect).toHaveBeenCalledTimes(1);
    // 还没到 0.5 秒：仍是翻开状态，不算配对成功
    advance(499);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe('0');
    advance(1);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('matched');
    expect(q('pe-card-' + b)!.getAttribute('data-state')).toBe('matched');
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe('1');
    expect(q('pe-pip-0')!.getAttribute('data-lit')).toBe('1');
    expect(q('pe-pip-1')!.getAttribute('data-lit')).toBe('0');
    // 已经配对的牌不能再点
    click('pe-card-' + a);
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe('1');
  });

  it('翻错一对：抖一下、耗 1 点电、提示不是同一个音节，0.8 秒后两张牌翻回去', () => {
    render(<PinyinEliminate onFinish={vi.fn()} level={LV} />);
    const [a, b] = MISMATCH;
    click('pe-card-' + a);
    click('pe-card-' + b);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-card-' + b)!.getAttribute('data-state')).toBe('up');
    expect(q('pe-card-' + a)!.getAttribute('data-shake')).toBe('1');
    expect(q('pe-card-' + b)!.getAttribute('data-shake')).toBe('1');
    expect(q('pe-tip')!.textContent).toContain('不是同一个音节');
    expect(sfxWrong).toHaveBeenCalledTimes(1);
    expect(q('pe-battery')!.getAttribute('data-count')).toBe(String(BATTERY - 1));
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe('0');
    // 冷却期内第三张牌点不动
    const third = DECK.findIndex((_, k) => k !== a && k !== b);
    click('pe-card-' + third);
    expect(q('pe-card-' + third)!.getAttribute('data-state')).toBe('down');
    advance(799);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
    advance(1);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('down');
    expect(q('pe-card-' + b)!.getAttribute('data-state')).toBe('down');
    expect(q('pe-card-' + a)!.textContent).toBe('?');
    expect(q('pe-card-' + a)!.getAttribute('data-shake')).toBe('0');
    // 翻回去后能重新翻
    click('pe-card-' + a);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('up');
  });

  it('六对全部配对：连对分包含连击奖励，只结算一次', () => {
    const onFinish = vi.fn();
    render(<PinyinEliminate onFinish={onFinish} level={LV} />);
    for (const [a, b] of PAIRS_IDX) {
      click('pe-card-' + a);
      click('pe-card-' + b);
      advance(500);
      expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('matched');
      expect(q('pe-card-' + b)!.getAttribute('data-state')).toBe('matched');
    }
    expect(q('pe-pairs')!.getAttribute('data-count')).toBe(String(PAIR_COUNT));
    expect(onFinish).toHaveBeenCalledTimes(1);
    // judgeAnswer：base 10，连对第 n 对 +5×(n-1)
    expect(onFinish).toHaveBeenCalledWith(10 + 15 + 20 + 25 + 30 + 35);
    advance(3000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('一直翻错把电量耗完：本局结算、牌面锁死、不再重复结算', () => {
    const onFinish = vi.fn();
    render(<PinyinEliminate onFinish={onFinish} level={LV} />);
    const [a, b] = MISMATCH;
    for (let k = 0; k < BATTERY; k += 1) {
      click('pe-card-' + a);
      click('pe-card-' + b);
      advance(800);
    }
    expect(q('pe-battery')!.getAttribute('data-count')).toBe('0');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('pe-card-' + a)).toHaveProperty('disabled', true);
    click('pe-card-' + a);
    expect(q('pe-card-' + a)!.getAttribute('data-state')).toBe('down');
    advance(3000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
