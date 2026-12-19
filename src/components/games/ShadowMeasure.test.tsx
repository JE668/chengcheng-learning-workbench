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

import ShadowMeasure from '@/components/games/ShadowMeasure';
import {
  MEASURE_BASE_SCORE,
  MEASURE_LEVELS,
  MEASURE_PERFECT_BONUS,
  MEASURE_STREAK_BONUS,
  MEASURE_WIN_TAPE_BONUS,
  buildMeasureRun,
} from '@/lib/game-rules/shadow-measure';

const SEED = 777;
const LV = 1;
const cfg = MEASURE_LEVELS[LV - 1];
const rounds = buildMeasureRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += MEASURE_BASE_SCORE + MEASURE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

const rightIdx = (i: number) => rounds[i].options.indexOf(rounds[i].answer);
const wrongIdx = (i: number) => (rightIdx(i) === 0 ? 1 : 0);

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/shadow-measure?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('影子测量', () => {
  it('开局：卷尺满格、第 1 棵树、标杆与树影的数字都在', () => {
    render(<ShadowMeasure onFinish={() => {}} level={LV} />);
    const r = rounds[0];
    expect(q('shadow-measure')).not.toBeNull();
    expect(q('tape-count')!.getAttribute('data-count')).toBe(String(cfg.tapes));
    expect(q('round-count')!.getAttribute('data-count')).toBe('0');
    expect(q('pole')!.getAttribute('data-height')).toBe(String(r.poleHeight));
    expect(q('pole')!.getAttribute('data-shadow')).toBe(String(r.poleShadow));
    expect(q('tree')!.getAttribute('data-shadow')).toBe(String(r.treeShadow));
    expect(q('tree-slot')!.getAttribute('data-filled')).toBe('0');
    expect(
      r.options.forEach((v, i) =>
        expect(q('card-' + i)!.getAttribute('data-value')).toBe(String(v))
      )
    );
    expect(q('measure-tip')!.textContent).toContain('几倍');
    expect(q('measure-result')).toBeNull();
  });

  it('贴对了：木牌写上树高、拿分，并讲出倍数关系', () => {
    render(<ShadowMeasure onFinish={() => {}} level={LV} />);
    const i = rightIdx(0);
    click('card-' + i);
    click('tree-slot');
    expect(q('tree-slot')!.getAttribute('data-filled')).toBe('1');
    expect(q('tree-slot')!.textContent).toContain('高 ');
    expect(q('measure-tip')!.textContent).toContain('倍');
    // 完美奖励在量对的那一刻就给（和服务端重放一致）
    expect(q('measure-score')!.querySelector('.tabular-nums')!.textContent).toBe(
      String(simScore([true]) + MEASURE_PERFECT_BONUS)
    );
  });

  it('贴错了：卷尺收回一格、木牌还是空的，提示里给出三个数字', () => {
    render(<ShadowMeasure onFinish={() => {}} level={LV} />);
    const r = rounds[0];
    click('card-' + wrongIdx(0));
    click('tree-slot');
    expect(q('tape-count')!.getAttribute('data-count')).toBe(String(cfg.tapes - 1));
    expect(q('tree-slot')!.getAttribute('data-filled')).toBe('0');
    const tip = q('measure-tip')!.textContent ?? '';
    expect(tip).toContain('不对');
    expect(tip).toContain(String(r.treeShadow));
  });

  it('量对一棵给完美奖励，然后换下一棵', () => {
    render(<ShadowMeasure onFinish={() => {}} level={LV} />);
    click('card-' + rightIdx(0));
    click('tree-slot');
    advance(900);
    expect(q('round-count')!.getAttribute('data-count')).toBe('1');
    expect(q('tree-slot')!.getAttribute('data-filled')).toBe('0');
    const score = Number(q('measure-score')!.querySelector('.tabular-nums')!.textContent);
    expect(score).toBe(simScore([true]) + MEASURE_PERFECT_BONUS);
  });

  it('全部量完：结算剩卷尺加分，onFinish 只报一次', () => {
    const onFinish = vi.fn();
    render(<ShadowMeasure onFinish={onFinish} level={LV} />);
    for (let i = 0; i < rounds.length; i += 1) {
      click('card-' + rightIdx(i));
      click('tree-slot');
      advance(900);
    }
    expect(q('measure-result')!.textContent).toContain(rounds.length + ' 棵树都量完了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(
      simScore(rounds.map(() => true)) +
        rounds.length * MEASURE_PERFECT_BONUS +
        cfg.tapes * MEASURE_WIN_TAPE_BONUS
    );
  });

  it('卷尺收光就收工', () => {
    const onFinish = vi.fn();
    render(<ShadowMeasure onFinish={onFinish} level={LV} />);
    for (let k = 0; k < cfg.tapes; k += 1) {
      click('card-' + wrongIdx(0));
      click('tree-slot');
    }
    expect(q('tape-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('measure-result')!.textContent).toContain('卷尺收光了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
