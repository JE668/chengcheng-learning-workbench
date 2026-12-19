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

import RadicalForge from '@/components/games/RadicalForge';
import {
  FORGE_BASE_SCORE,
  FORGE_FAMILY_BONUS,
  FORGE_LEVELS,
  FORGE_PERFECT_BONUS,
  FORGE_STREAK_BONUS,
  FORGE_WIN_INK_BONUS,
  buildForgeRun,
  familyPairs,
} from '@/lib/game-rules/radical-forge';

const SEED = 777;
const LV = 1;
const cfg = FORGE_LEVELS[LV - 1];
const rounds = buildForgeRun(SEED, LV);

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
      score += FORGE_BASE_SCORE + FORGE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/radical-forge?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('偏旁锻造铺 radical-forge', () => {
  it('首帧摆好招牌、空字坯与部件架', () => {
    render(<RadicalForge onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    expect(q('ink-count')!.getAttribute('data-count')).toBe(String(cfg.ink));
    expect(q('char-count')!.getAttribute('data-count')).toBe('0');
    expect(q('sign')!.textContent).toContain(first.target.char);
    expect(q('sign')!.textContent).toContain(first.target.word);
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('0');
    expect(document.querySelectorAll('[data-testid^="part-"]').length).toBe(first.rack.length);
    expect(q('part-0')!.getAttribute('data-part')).toBe(first.rack[0]);
    expect(q('forge-tip')!.textContent).toContain('偏旁');
  });

  it('先偏旁再右半，两半都对就成字并进下一块', () => {
    render(<RadicalForge onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const leftIdx = first.rack.indexOf(first.target.left);
    const rightIdx = first.rack.indexOf(first.target.right);
    click('part-' + leftIdx);
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('1');
    expect(q('forge-tip')!.textContent).toContain('再挑右半');
    expect(q('forge-score')!.textContent).toContain(String(simScore([true])));

    click('part-' + rightIdx);
    expect(q('slot-1')!.getAttribute('data-filled')).toBe('1');
    expect(q('forge-tip')!.textContent).toContain('一次都没取错');
    const expected = simScore([true, true]) + FORGE_PERFECT_BONUS;
    expect(q('forge-score')!.textContent).toContain(String(expected));

    advance(800);
    expect(q('char-count')!.getAttribute('data-count')).toBe('1');
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('part-0')!.getAttribute('data-used')).toBe('0');
  });

  it('连续两块字坯同一个右半：摆出整个家族，HUD 记同家族连击', () => {
    render(<RadicalForge onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const second = rounds[1];
    expect(second.target.right).toBe(first.target.right);
    for (const part of [first.target.left, first.target.right]) {
      click('part-' + first.rack.indexOf(part));
    }
    advance(800);
    for (const part of [second.target.left, second.target.right]) {
      click('part-' + second.rack.indexOf(part));
    }
    expect(q('family-count')!.getAttribute('data-count')).toBe('1');
    const note = q('family-note')!;
    expect(note.textContent).toContain('同一个右半「' + second.target.right + '」');
    expect(note.textContent).toContain(second.target.char);
  });

  it('取错就废一滴墨，字坯不动，那张卡还能再用', () => {
    render(<RadicalForge onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const own = [first.target.left, first.target.right];
    const bad = first.rack.findIndex((p) => !own.includes(p));
    expect(bad).toBeGreaterThanOrEqual(0);
    click('part-' + bad);
    expect(q('ink-count')!.getAttribute('data-count')).toBe(String(cfg.ink - 1));
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('forge-tip')!.textContent).toContain('废一滴墨');
    expect(q('part-' + bad)!.getAttribute('data-used')).toBe('0');
  });

  it('全部打成：结算写「全部打成」，分数含每字完美分与剩余墨汁奖励', () => {
    const onFinish = vi.fn();
    render(<RadicalForge onFinish={onFinish} level={LV} />);
    let placed = 0;
    rounds.forEach((round, i) => {
      for (const part of [round.target.left, round.target.right]) {
        click('part-' + round.rack.indexOf(part));
        placed += 1;
      }
      advance(800);
    });
    expect(q('forge-result')!.textContent).toContain('全部打成');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(Array.from({ length: placed }, () => true)) +
      rounds.length * FORGE_PERFECT_BONUS +
      familyPairs(rounds) * FORGE_FAMILY_BONUS +
      cfg.ink * FORGE_WIN_INK_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('墨用完：结算写「墨用完」，只结算一次', () => {
    const onFinish = vi.fn();
    render(<RadicalForge onFinish={onFinish} level={LV} />);
    const first = rounds[0];
    const own = [first.target.left, first.target.right];
    const bad = first.rack.findIndex((p) => !own.includes(p));
    for (let i = 0; i < cfg.ink; i += 1) click('part-' + bad);
    advance(900);
    advance(700);
    expect(q('forge-result')!.textContent).toContain('墨用完了');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
  it('按住偏旁拖到左槽就落位，拖到右槽先提示按顺序来', () => {
    render(<RadicalForge onFinish={vi.fn()} level={LV} />);
    const first = rounds[0];
    const leftIdx = first.rack.indexOf(first.target.left);
    const box = (left: number, right: number) => () =>
      ({
        left,
        top: 0,
        right,
        bottom: 100,
        width: right - left,
        height: 100,
        x: left,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    (q('slot-0') as HTMLElement).getBoundingClientRect = box(0, 100);
    (q('slot-1') as HTMLElement).getBoundingClientRect = box(200, 300);

    const tile = q('part-' + leftIdx)!;
    fireEvent.pointerDown(tile, { clientX: 5, clientY: 5 });
    fireEvent.pointerMove(window, { clientX: 250, clientY: 50 });
    fireEvent.pointerUp(window, { clientX: 250, clientY: 50 });
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('0');
    expect(q('forge-tip')!.textContent).toContain('按顺序来');

    fireEvent.pointerDown(tile, { clientX: 5, clientY: 5 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
    expect(q('slot-0')!.getAttribute('data-filled')).toBe('1');
    expect(q('slot-0')!.textContent).toContain(first.target.left);
  });
});
