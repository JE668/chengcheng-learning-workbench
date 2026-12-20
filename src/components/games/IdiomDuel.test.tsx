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

import IdiomDuel from '@/components/games/IdiomDuel';
import {
  IDIOM_BASE_SCORE,
  IDIOM_LEVELS,
  IDIOM_PERFECT_BONUS,
  IDIOM_STREAK_BONUS,
  IDIOM_WIN_QUILL_BONUS,
  buildIdiomRun,
  rivalOk,
  rivalPlan,
  rivalSteals,
} from '@/lib/game-rules/idiom-duel';

const SEED = 2026;
const LV = 1;
const cfg = IDIOM_LEVELS[LV - 1];
const rounds = buildIdiomRun(SEED, LV);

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
      score += IDIOM_BASE_SCORE + IDIOM_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

const wrongPick = (i: number) => (rounds[i].answer + 1) % rounds[i].cards.length;

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/idiom-duel?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('成语对牌 idiom-duel', () => {
  it('首帧：笔墨满、题面缺一个字、牌桌上摆着四张牌', () => {
    render(<IdiomDuel onFinish={vi.fn()} level={LV} />);
    expect(attr('quill-count', 'count')).toBe(String(cfg.quills));
    expect(attr('duel-count', 'count')).toBe('0');
    expect(q('order')?.textContent).toContain('第 1 局');
    expect(q('prompt')?.textContent).toContain('?');
    const cards = document.querySelectorAll('[data-char]');
    expect(cards.length).toBe(cfg.options);
    expect(Array.from(cards).map((c) => c.getAttribute('data-char'))).toContain(
      rounds[0].cards[rounds[0].answer]
    );
  });

  it('压对一张：得分 12+8，760ms 后换下一局', () => {
    render(<IdiomDuel onFinish={vi.fn()} level={LV} />);
    click('card-' + rounds[0].answer);
    expect(q('duel-tip')?.textContent).toContain('压对了');
    expect(q('duel-score')?.textContent).toBe(String(IDIOM_BASE_SCORE + IDIOM_PERFECT_BONUS));
    expect(attr('duel-count', 'count')).toBe('0');
    advance(760);
    expect(attr('duel-count', 'count')).toBe('1');
    expect(q('order')?.textContent).toContain('第 2 局');
  });

  it('压错一张：折一支笔墨，牌局还在这一局', () => {
    render(<IdiomDuel onFinish={vi.fn()} level={LV} />);
    click('card-' + wrongPick(0));
    expect(attr('quill-count', 'count')).toBe(String(cfg.quills - 1));
    expect(q('duel-tip')?.textContent).toContain('压不上');
    expect(attr('duel-count', 'count')).toBe('0');
    click('card-' + rounds[0].answer);
    expect(attr('duel-count', 'count')).toBe('0');
    advance(760);
    expect(attr('duel-count', 'count')).toBe('1');
  });
  it('全部压对：结算含「全压中了」，分数 = 连对分 + 每局完美奖励 + 剩余笔墨奖励', () => {
    const onFinish = vi.fn();
    render(<IdiomDuel onFinish={onFinish} level={LV} />);
    for (let i = 0; i < rounds.length; i += 1) {
      click('card-' + rounds[i].answer);
      advance(760);
    }
    expect(q('duel-result')?.textContent).toContain('全压中了');
    expect(onFinish).not.toHaveBeenCalled();
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const steals = rivalSteals(rivalPlan(SEED, LV), rounds.length);
    expect(onFinish.mock.calls[0][0]).toBe(
      simScore(rounds.map(() => true)) +
        rounds.length * IDIOM_PERFECT_BONUS +
        (cfg.quills - steals) * IDIOM_WIN_QUILL_BONUS
    );
  });

  it('萌可真的会出手：它答对的局记进比分，够 3 局顺走一支笔墨', () => {
    let seed = SEED;
    for (let s = 2026; s <= 2300; s += 1) {
      if (rivalOk(rivalPlan(s, LV), cfg.goal) >= 3) {
        seed = s;
        break;
      }
    }
    window.history.replaceState({}, '', '/games/idiom-duel?seed=' + seed);
    const rs = buildIdiomRun(seed, LV);
    const plan = rivalPlan(seed, LV);
    render(<IdiomDuel onFinish={vi.fn()} level={LV} />);
    expect(attr('rival-score', 'score')).toBe('0');
    expect(q('rival-bar')?.textContent).toContain('萌可');
    let played = 0;
    for (let i = 0; i < rs.length; i += 1) {
      if (q('duel-result')) break;
      click('card-' + rs[i].answer);
      played = i + 1;
      advance(760);
    }
    const rivalWins = rivalOk(plan, played);
    expect(attr('rival-score', 'score')).toBe(String(rivalWins * 10));
    expect(attr('quill-count', 'count')).toBe(String(cfg.quills - rivalSteals(plan, played)));
    advance(900);
    expect(q('duel-versus')?.textContent).toContain('萌可');
    expect(rivalWins).toBeGreaterThanOrEqual(3);
    expect(q('duel-rival-note')?.textContent).toContain(
      '顺走你 ' + Math.floor(rivalWins / 3) + ' 支笔墨'
    );
  });

  it('笔墨折光：结算显示笔墨用完，只结算一次', () => {
    const onFinish = vi.fn();
    render(<IdiomDuel onFinish={onFinish} level={LV} />);
    for (let i = 0; i < cfg.quills; i += 1) {
      click('card-' + wrongPick(0));
    }
    expect(attr('quill-count', 'count')).toBe('0');
    advance(900);
    expect(q('duel-result')?.textContent).toContain('笔墨用完了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
