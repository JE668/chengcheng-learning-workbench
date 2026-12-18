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

import CastleDefense from '@/components/games/CastleDefense';
import {
  DEFENSE_BASE_SCORE,
  DEFENSE_LEVELS,
  DEFENSE_PERFECT_BONUS,
  DEFENSE_STREAK_BONUS,
  DEFENSE_WIN_WALL_BONUS,
  buildDefenseRun,
} from '@/lib/game-rules/castle-defense';

const SEED = 2026;
const LV = 1;
const cfg = DEFENSE_LEVELS[LV - 1];
const waves = buildDefenseRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');
const attr = (id: string, name: string) => q(id)?.getAttribute('data-' + name);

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
      score += DEFENSE_BASE_SCORE + DEFENSE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

const wrongPick = (i: number) => (waves[i].question.answerIndex + 1) % 4;

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/castle-defense?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('口算守城 castle-defense', () => {
  it('首帧：城墙满、第一波怪物、四个炮位、题面是一道口算', () => {
    render(<CastleDefense onFinish={vi.fn()} level={LV} />);
    expect(attr('wall-count', 'count')).toBe(String(cfg.walls));
    expect(attr('wave-count', 'count')).toBe('0');
    expect(q('order')?.textContent).toContain('第 1 波');
    expect(q('monster')?.getAttribute('data-distance')).toBe(String(waves[0].distance));
    expect(q('question')?.textContent).toContain('=');
    expect(document.querySelectorAll('[data-value]').length).toBe(4);
  });

  it('答对一炮：得分涨 12，700ms 后换下一波', () => {
    render(<CastleDefense onFinish={vi.fn()} level={LV} />);
    click('turret-' + waves[0].question.answerIndex);
    expect(q('defense-tip')?.textContent).toContain('轰回去');
    expect(q('defense-score')?.textContent).toBe(String(DEFENSE_BASE_SCORE));
    expect(attr('wave-count', 'count')).toBe('0');
    advance(700);
    expect(attr('wave-count', 'count')).toBe('1');
    expect(q('order')?.textContent).toContain('第 2 波');
  });

  it('答错：城墙少一段，900ms 后怪物破门继续下一波', () => {
    render(<CastleDefense onFinish={vi.fn()} level={LV} />);
    click('turret-' + wrongPick(0));
    expect(attr('wall-count', 'count')).toBe(String(cfg.walls - 1));
    expect(q('defense-tip')?.textContent).toContain('撞破');
    advance(900);
    expect(attr('wave-count', 'count')).toBe('1');
  });

  it('全部答对：结算含「城门守住了」，分数 = 连对分 + 完美奖励 + 城墙奖励', () => {
    const onFinish = vi.fn();
    render(<CastleDefense onFinish={onFinish} level={LV} />);
    for (let i = 0; i < waves.length; i += 1) {
      click('turret-' + waves[i].question.answerIndex);
      advance(700);
    }
    expect(q('defense-result')?.textContent).toContain('城门守住了');
    expect(onFinish).not.toHaveBeenCalled();
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(
      simScore(waves.map(() => true)) + DEFENSE_PERFECT_BONUS + cfg.walls * DEFENSE_WIN_WALL_BONUS
    );
  });

  it('城墙全破：结算显示被撞破，只结算一次', () => {
    const onFinish = vi.fn();
    render(<CastleDefense onFinish={onFinish} level={LV} />);
    for (let i = 0; i < cfg.walls; i += 1) {
      click('turret-' + wrongPick(i));
      advance(900);
    }
    expect(q('defense-result')?.textContent).toContain('撞破');
    advance(900);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
