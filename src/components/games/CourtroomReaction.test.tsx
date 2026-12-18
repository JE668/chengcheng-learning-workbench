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

import CourtroomReaction from '@/components/games/CourtroomReaction';
import {
  COURT_BASE_SCORE,
  COURT_LEVELS,
  COURT_PERFECT_BONUS,
  COURT_REASON_BONUS,
  COURT_STREAK_BONUS,
  COURT_TIME,
  COURT_WIN_GAVEL_BONUS,
  buildCourtRun,
} from '@/lib/game-rules/courtroom-reaction';

const SEED = 2026;
const LV = 1;
const cfg = COURT_LEVELS[LV - 1];
const rounds = buildCourtRun(SEED, LV);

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
      score += COURT_BASE_SCORE + COURT_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/courtroom-reaction?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('病句法庭 courtroom-reaction', () => {
  it('首帧开庭：法槌满格、卷宗摊开、只有两个判定票', () => {
    render(<CourtroomReaction onFinish={vi.fn()} level={LV} />);
    expect(q('gavel-count')!.getAttribute('data-count')).toBe(String(cfg.gavels));
    expect(q('case-count')!.getAttribute('data-count')).toBe('0');
    expect(q('order')!.textContent).toContain('第 1 堂');
    expect(q('docket')!.textContent).toContain(rounds[0].text);
    expect(q('court-timer')!.getAttribute('data-left')).toBe(String(COURT_TIME));
    expect(q('verdict-ok')).not.toBeNull();
    expect(q('verdict-bad')).not.toBeNull();
    expect(q('reason-panel')).toBeNull();
  });

  it('判成有毛病：摊开三个病因选项', () => {
    render(<CourtroomReaction onFinish={vi.fn()} level={LV} />);
    expect(rounds[0].bad).toBe(true);
    click('verdict-bad');
    expect(q('reason-panel')).not.toBeNull();
    expect(document.querySelectorAll('[data-reason]')).toHaveLength(3);
    expect(q('court-tip')!.textContent).toContain('判对了');
    expect(q('court-score')!.textContent).toContain(String(COURT_BASE_SCORE));
  });

  it('把病句判成通顺：少一次法槌，这一堂作废', () => {
    render(<CourtroomReaction onFinish={vi.fn()} level={LV} />);
    click('verdict-ok');
    expect(q('gavel-count')!.getAttribute('data-count')).toBe(String(cfg.gavels - 1));
    expect(q('court-tip')!.textContent).toContain('确实有毛病');
    advance(1000);
    expect(q('case-count')!.getAttribute('data-count')).toBe('1');
  });

  it('说出病因：一锤定音奖励到手，进入下一堂', () => {
    render(<CourtroomReaction onFinish={vi.fn()} level={LV} />);
    click('verdict-bad');
    click('reason-' + rounds[0].answerIndex);
    expect(q('court-tip')!.textContent).toContain(rounds[0].tip.slice(0, 6));
    const expected = simScore([true, true]) + COURT_REASON_BONUS;
    expect(q('court-score')!.textContent).toContain(String(expected));
    advance(1100);
    expect(q('case-count')!.getAttribute('data-count')).toBe('1');
  });

  it('审完全部堂 → 今天全部退庭，分数 = 连对分 + 一锤定音 + 无差错 + 剩余法槌', () => {
    const onFinish = vi.fn();
    render(<CourtroomReaction onFinish={onFinish} level={LV} />);
    const flags: boolean[] = [];
    let badCount = 0;
    for (const round of rounds) {
      click(round.bad ? 'verdict-bad' : 'verdict-ok');
      flags.push(true);
      if (round.bad) {
        click('reason-' + round.answerIndex);
        flags.push(true);
        badCount += 1;
      }
      advance(1200);
    }
    expect(q('court-result')!.textContent).toContain('今天全部退庭');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(flags) +
      badCount * COURT_REASON_BONUS +
      COURT_PERFECT_BONUS +
      cfg.gavels * COURT_WIN_GAVEL_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('庭审超时：这一堂作废，法槌少一次', () => {
    render(<CourtroomReaction onFinish={vi.fn()} level={LV} />);
    advance(COURT_TIME * 1000);
    expect(q('gavel-count')!.getAttribute('data-count')).toBe(String(cfg.gavels - 1));
    expect(q('court-tip')!.textContent).toContain('超时');
    advance(1000);
    expect(q('case-count')!.getAttribute('data-count')).toBe('1');
  });

  it('法槌用光 → 这一庭先休了，onFinish 只调一次', () => {
    const onFinish = vi.fn();
    render(<CourtroomReaction onFinish={onFinish} level={LV} />);
    for (let i = 0; i < cfg.gavels; i += 1) {
      const round = rounds[i];
      click(round.bad ? 'verdict-ok' : 'verdict-bad');
      advance(1000);
    }
    expect(q('gavel-count')!.getAttribute('data-count')).toBe('0');
    expect(q('court-result')!.textContent).toContain('法槌用完了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
