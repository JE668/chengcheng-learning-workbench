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

import FloatSink from '@/components/games/FloatSink';
import {
  FLOAT_BASE_SCORE,
  FLOAT_LEVELS,
  FLOAT_PERFECT_BONUS,
  FLOAT_STREAK_BONUS,
  FLOAT_WIN_SPILL_BONUS,
  buildFloatRun,
  sideOf,
} from '@/lib/game-rules/float-sink';

const SEED = 777;
const LV = 1;
const cfg = FLOAT_LEVELS[LV - 1];
const rounds = buildFloatRun(SEED, LV);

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
      score += FLOAT_BASE_SCORE + FLOAT_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 把某一盆按正确答案依次放好 */
function dropAll(roundIdx: number) {
  const r = rounds[roundIdx];
  r.objects.forEach((obj, i) => {
    click('obj-' + i);
    click('bin-' + sideOf(obj, r.liquid));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/float-sink?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('浮沉实验', () => {
  it('开局：三格水、第 1 盆清水、物体卡带密度，筐是空的', () => {
    render(<FloatSink onFinish={() => {}} level={LV} />);
    expect(q('float-sink')).not.toBeNull();
    expect(q('spill-count')!.getAttribute('data-count')).toBe(String(cfg.spill));
    expect(q('round-count')!.getAttribute('data-count')).toBe('0');
    expect(q('liquid')!.getAttribute('data-density')).toBe(String(rounds[0].liquid.density));
    expect(q('bin-float')!.getAttribute('data-count')).toBe('0');
    expect(q('bin-sink')!.getAttribute('data-count')).toBe('0');
    rounds[0].objects.forEach((obj, i) => {
      expect(q('obj-' + i)!.getAttribute('data-density')).toBe(String(obj.density));
      expect(q('obj-' + i)!.getAttribute('data-placed')).toBe('0');
    });
    expect(q('float-tip')!.textContent).toContain('拖');
    expect(q('float-result')).toBeNull();
  });

  it('放对了就进筐、拿分，还告诉孩子谁比谁轻', () => {
    render(<FloatSink onFinish={() => {}} level={LV} />);
    const r = rounds[0];
    const i = r.objects.findIndex((o) => sideOf(o, r.liquid) === 'float');
    click('obj-' + i);
    click('bin-float');
    expect(q('obj-' + i)!.getAttribute('data-placed')).toBe('1');
    expect(q('bin-float')!.getAttribute('data-count')).toBe('1');
    expect(q('bin-sink')!.getAttribute('data-count')).toBe('0');
    expect(q('float-tip')!.textContent).toContain('轻，浮起来');
    expect(q('float-score')!.querySelector('.tabular-nums')!.textContent).toBe(
      String(simScore([true]))
    );
  });

  it('放错筐：水漏一格、卡留在桌上，提示里写出两个密度', () => {
    render(<FloatSink onFinish={() => {}} level={LV} />);
    const r = rounds[0];
    const i = r.objects.findIndex((o) => sideOf(o, r.liquid) === 'float');
    const wrong = sideOf(r.objects[i], r.liquid) === 'float' ? 'sink' : 'float';
    click('obj-' + i);
    click('bin-' + wrong);
    expect(q('spill-count')!.getAttribute('data-count')).toBe(String(cfg.spill - 1));
    expect(q('obj-' + i)!.getAttribute('data-placed')).toBe('0');
    expect(q('bin-' + wrong)!.getAttribute('data-count')).toBe('0');
    const tip = q('float-tip')!.textContent ?? '';
    expect(tip).toContain('不对');
    expect(tip).toContain(String(r.objects[i].density));
    expect(tip).toContain(String(r.liquid.density));
  });

  it('一盆放满给完美奖励，然后换下一盆', () => {
    render(<FloatSink onFinish={() => {}} level={LV} />);
    dropAll(0);
    expect(q('round-count')!.getAttribute('data-count')).toBe('0');
    advance(800);
    expect(q('round-count')!.getAttribute('data-count')).toBe('1');
    expect(q('bin-float')!.getAttribute('data-count')).toBe('0');
    expect(q('bin-sink')!.getAttribute('data-count')).toBe('0');
    const score = Number(q('float-score')!.querySelector('.tabular-nums')!.textContent);
    expect(score).toBe(simScore(rounds[0].objects.map(() => true)) + FLOAT_PERFECT_BONUS);
  });

  it('全部放完：结算剩水加分，onFinish 只报一次', () => {
    const onFinish = vi.fn();
    render(<FloatSink onFinish={onFinish} level={LV} />);
    let ok = 0;
    for (let r = 0; r < rounds.length; r += 1) {
      dropAll(r);
      ok += rounds[r].objects.length;
      advance(800);
    }
    expect(q('float-result')!.textContent).toContain(rounds.length + ' 盆都比完了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(
      simScore(Array.from({ length: ok }, () => true)) +
        rounds.length * FLOAT_PERFECT_BONUS +
        cfg.spill * FLOAT_WIN_SPILL_BONUS
    );
  });

  it('水漏光了就收工', () => {
    const onFinish = vi.fn();
    render(<FloatSink onFinish={onFinish} level={LV} />);
    const r = rounds[0];
    for (let k = 0; k < cfg.spill; k += 1) {
      const i = r.objects.findIndex((o) => sideOf(o, r.liquid) === 'float');
      const wrong = sideOf(r.objects[i], r.liquid) === 'float' ? 'sink' : 'float';
      click('obj-' + i);
      click('bin-' + wrong);
    }
    expect(q('spill-count')!.getAttribute('data-count')).toBe('0');
    advance(900);
    expect(q('float-result')!.textContent).toContain('水漏光了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
