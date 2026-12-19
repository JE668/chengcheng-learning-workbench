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

import MagnetPoles from '@/components/games/MagnetPoles';
import {
  MAGNET_BASE_SCORE,
  MAGNET_LEVELS,
  MAGNET_PERFECT_BONUS,
  MAGNET_STREAK_BONUS,
  MAGNET_WIN_POWER_BONUS,
  allLinked,
  buildMagnetRun,
  distanceToLinked,
  flipMagnet,
  type MagnetRound,
} from '@/lib/game-rules/magnet-poles';

const SEED = 777;
const LV = 1;
const cfg = MAGNET_LEVELS[LV - 1];
const rounds = buildMagnetRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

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
      score += MAGNET_BASE_SCORE + MAGNET_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 这一排按「更接近摆好」的顺序该翻哪几块（跳过锁定的） */
function planOf(round: MagnetRound): number[] {
  let states = round.puzzle.initial.slice();
  const plan: number[] = [];
  let guard = 0;
  while (!allLinked(states, round.puzzle.links) && guard < 20) {
    guard += 1;
    const before = distanceToLinked(states, round.puzzle.links, round.puzzle.locked);
    let moved = false;
    for (let i = 0; i < states.length && !moved; i += 1) {
      if (round.puzzle.locked.includes(i)) continue;
      const next = flipMagnet(states, i);
      if (distanceToLinked(next, round.puzzle.links, round.puzzle.locked) < before) {
        states = next;
        plan.push(i);
        moved = true;
      }
    }
  }
  return plan;
}

/** 翻了也不会更接近摆好的那块（翻错） */
function wrongMagnet(round: MagnetRound): number {
  const states = round.puzzle.initial.slice();
  const before = distanceToLinked(states, round.puzzle.links, round.puzzle.locked);
  for (let i = 0; i < states.length; i += 1) {
    if (round.puzzle.locked.includes(i)) continue;
    if (
      distanceToLinked(flipMagnet(states, i), round.puzzle.links, round.puzzle.locked) >= before
    ) {
      return i;
    }
  }
  return -1;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/magnet-poles?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('MagnetPoles', () => {
  it('开局：磁力满、第一排上场、三块磁铁与两张关系牌', () => {
    render(<MagnetPoles onFinish={vi.fn()} level={LV} />);
    expect(q('power-count')!.getAttribute('data-count')).toBe(String(cfg.power));
    expect(q('puzzle-count')!.getAttribute('data-count')).toBe('0');
    expect(document.querySelectorAll('button[data-testid^="magnet-"]').length).toBe(cfg.size);
    expect(document.querySelectorAll('[data-testid^="link-"]').length).toBe(cfg.size - 1);
    expect(q('magnet-0')!.getAttribute('data-locked')).toBe('1');
    expect(q('link-0')!.getAttribute('data-kind')).toBe(rounds[0].puzzle.links[0]);
    const [left, right] = rounds[0].puzzle.initial;
    const samePole = Math.sign(left) === Math.sign(right);
    const ok = rounds[0].puzzle.links[0] === 'attract' ? samePole : !samePole;
    expect(q('link-0')!.getAttribute('data-ok')).toBe(ok ? '1' : '0');
    expect(q('magnet-prompt')!.textContent).toContain('最少翻');
  });

  it('按最少步数翻完一排，拿到一次摆好奖励，再进下一排', () => {
    render(<MagnetPoles onFinish={vi.fn()} level={LV} />);
    const plan = planOf(rounds[0]);
    for (const i of plan) click('magnet-' + i);
    const lastLink = q('link-' + (cfg.size - 2))!;
    expect(lastLink.getAttribute('data-ok')).toBe('1');
    const expected = simScore(plan.map(() => true)) + MAGNET_PERFECT_BONUS;
    expect(q('magnet-score')!.textContent).toContain(String(expected));
    expect(q('magnet-tip')!.textContent).toContain('一次摆好');
    advance(800);
    expect(q('puzzle-count')!.getAttribute('data-count')).toBe('1');
  });

  it('翻错一块：磁力少一格、磁铁弹回去、这一排没有完美分', () => {
    render(<MagnetPoles onFinish={vi.fn()} level={LV} />);
    const bad = wrongMagnet(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const before = q('magnet-' + bad)!.getAttribute('data-polarity');
    click('magnet-' + bad);
    expect(q('power-count')!.getAttribute('data-count')).toBe(String(cfg.power - 1));
    expect(q('magnet-' + bad)!.getAttribute('data-polarity')).toBe(before);
    expect(q('magnet-tip')!.textContent).toContain('弹回');
    for (const i of planOf(rounds[0])) click('magnet-' + i);
    const expected = simScore([false, ...planOf(rounds[0]).map(() => true)]);
    expect(q('magnet-score')!.textContent).toContain(String(expected));
    expect(q('magnet-tip')!.textContent).not.toContain('一次摆好');
  });

  it('全部排摆好：结算分数 = 逐翻分 + 每排完美分 + 剩余磁力奖励', () => {
    const onFinish = vi.fn();
    render(<MagnetPoles onFinish={onFinish} level={LV} />);
    let seq: boolean[] = [];
    for (const round of rounds) {
      const plan = planOf(round);
      for (const i of plan) click('magnet-' + i);
      seq = seq.concat(plan.map(() => true));
      advance(800);
    }
    expect(q('magnet-result')!.textContent).toContain('摆好');
    const expected =
      simScore(seq) +
      rounds.length * MAGNET_PERFECT_BONUS +
      (cfg.power - seq.length) * MAGNET_WIN_POWER_BONUS;
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(expected);
  });

  it('磁力耗光：结算显示磁力用完，只结算一次', () => {
    const onFinish = vi.fn();
    render(<MagnetPoles onFinish={onFinish} level={LV} />);
    const bad = wrongMagnet(rounds[0]);
    for (let i = 0; i < cfg.power; i += 1) click('magnet-' + bad);
    expect(q('power-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    advance(700);
    expect(q('magnet-result')!.textContent).toContain('磁力用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
