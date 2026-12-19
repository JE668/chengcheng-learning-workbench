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

import WordBake from '@/components/games/WordBake';
import {
  BAKE_BASE_SCORE,
  BAKE_LEVELS,
  BAKE_PERFECT_BONUS,
  BAKE_STREAK_BONUS,
  BAKE_WIN_BURN_BONUS,
  buildBakeRun,
} from '@/lib/game-rules/word-bake';

const SEED = 777;
const LV = 1;
const cfg = BAKE_LEVELS[LV - 1];
const rounds = buildBakeRun(SEED, LV);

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
      score += BAKE_BASE_SCORE + BAKE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 按顺序取卡：返回每块字母用的字母架下标。 */
function picks(round: (typeof rounds)[number]): number[] {
  const taken = new Set<number>();
  return round.word.word.split('').map((ch) => {
    const idx = round.tray.findIndex((c, k) => c === ch && !taken.has(k));
    taken.add(idx);
    return idx;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/word-bake?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('单词烘焙房 word-bake', () => {
  it('首帧摆好字母架与烤盘空位，烤箱按钮不能点', () => {
    render(<WordBake onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('burn-count')!.getAttribute('data-count')).toBe(String(cfg.burns));
    expect(q('word-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain(first.word.zh);
    expect(q('order')!.textContent).not.toContain(first.word.word);
    const slots = document.querySelectorAll('[data-testid^="slot-"]');
    expect(slots).toHaveLength(first.word.word.length);
    for (const slot of Array.from(slots)) expect(slot.getAttribute('data-filled')).toBe('0');
    const tiles = document.querySelectorAll('[data-testid^="tile-"]');
    expect(tiles).toHaveLength(first.tray.length);
    expect((q('bake-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(q('bake-tip')!.textContent).toContain('听一听');
  });

  it('按顺序放对字母：进烤盘、加分，排满后烤箱才能点，烤完换下一单', () => {
    render(<WordBake onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const order = picks(first);
    for (let i = 0; i < order.length; i += 1) {
      click('tile-' + order[i]);
      expect(q('slot-' + i)!.getAttribute('data-filled')).toBe('1');
    }
    expect(q('bake-score')!.textContent).toContain(
      String(simScore(order.map(() => true)) + BAKE_PERFECT_BONUS)
    );
    expect((q('bake-btn') as HTMLButtonElement).disabled).toBe(false);
    click('bake-btn');
    expect(q('word-count')!.getAttribute('data-count')).toBe('1');
    expect((q('bake-btn') as HTMLButtonElement).disabled).toBe(true);
    const second = rounds[1];
    expect(document.querySelectorAll('[data-testid^="slot-"]')).toHaveLength(
      second.word.word.length
    );
    for (const slot of Array.from(document.querySelectorAll('[data-testid^="slot-"]'))) {
      expect(slot.getAttribute('data-filled')).toBe('0');
    }
  });

  it('放错一块字母：烤糊一次，烤盘不变，提示放回字母架', () => {
    render(<WordBake onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const wrongIdx = first.tray.findIndex((c) => c !== first.word.word[0]);
    click('tile-' + wrongIdx);
    expect(q('burn-count')!.getAttribute('data-count')).toBe(String(cfg.burns - 1));
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('bake-tip')!.textContent).toContain('烤糊');
    // 放错不占卡位，之后还能按顺序拼完
    const order = picks(first);
    for (let i = 0; i < order.length; i += 1) click('tile-' + order[i]);
    expect((q('bake-btn') as HTMLButtonElement).disabled).toBe(false);
  });

  it('全部烤完：结算分数 = 逐题分 + 完美分 + 剩余机会奖励，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<WordBake onFinish={onFinish} level={LV} />);
    const seq: boolean[] = [];
    for (const round of rounds) {
      for (const idx of picks(round)) {
        click('tile-' + idx);
        seq.push(true);
      }
      click('bake-btn');
    }
    expect(q('bake-result')!.textContent).toContain('出炉');
    advance(900);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(seq) + rounds.length * BAKE_PERFECT_BONUS + cfg.burns * BAKE_WIN_BURN_BONUS
    );
  });

  it('烤糊次数用完：结算页出现，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<WordBake onFinish={onFinish} level={LV} />);
    const first = rounds[0];
    const wrongIdx = first.tray.findIndex((c) => c !== first.word.word[0]);
    for (let i = 0; i < cfg.burns; i += 1) click('tile-' + wrongIdx);
    expect(q('burn-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('bake-result')!.textContent).toContain('糊味');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
  it('按住字母拖到烤盘上，落点就是烤盘', () => {
    render(<WordBake onFinish={vi.fn()} level={LV} />);
    const tray = q('tray')!;
    tray.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 100,
        bottom: 100,
        width: 100,
        height: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    const idx = picks(rounds[0])[0];
    const tile = q('tile-' + idx)!;
    fireEvent.pointerDown(tile, { clientX: 5, clientY: 5 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
    expect(q('drag-ghost')).not.toBeNull();
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('1');
    expect(q('slot-0')!.textContent).toBe(rounds[0].word.word[0]);
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
    // 拖完紧跟的那一次 click 要被吃掉，同一张卡不能再放一次
    fireEvent.click(q('tile-' + idx)!);
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
  });
});
