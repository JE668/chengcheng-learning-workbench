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

import ToneSlide from '@/components/games/ToneSlide';
import {
  TONE_BASE_SCORE,
  TONE_LEVELS,
  TONE_PERFECT_BONUS,
  TONE_STREAK_BONUS,
  TONE_WIN_LUBE_BONUS,
  buildToneRun,
} from '@/lib/game-rules/tone-slide';
import { focusRounds } from '@/lib/game-focus';
import { slideTag } from '@/lib/game-rules/more-tags';

const SEED = 777;
const LV = 1;
const cfg = TONE_LEVELS[LV - 1];
const rounds = buildToneRun(SEED, LV);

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
      score += TONE_BASE_SCORE + TONE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/tone-slide?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('声调滑梯', () => {
  it('开局：三格油、零趟、题目不给拼音，小车停在起点', () => {
    render(<ToneSlide onFinish={() => {}} level={LV} />);
    expect(q('tone-slide')).not.toBeNull();
    expect(q('lube-count')!.getAttribute('data-count')).toBe(String(cfg.lube));
    expect(q('tone-count')!.getAttribute('data-count')).toBe('0');
    const prompt = q('tone-prompt')!.textContent ?? '';
    expect(prompt).toContain(rounds[0].card.char);
    expect(prompt).toContain(rounds[0].card.word);
    expect(prompt).not.toContain(rounds[0].card.base);
    for (const tone of [1, 2, 3, 4]) {
      expect(q('step-' + tone)).not.toBeNull();
      expect(q('step-' + tone)!.getAttribute('data-landed')).toBe('0');
    }
    expect(q('car')!.textContent).toContain(rounds[0].card.char);
    expect(q('tone-tip')!.textContent).toContain('按住小车');
    expect(q('tone-result')).toBeNull();
  });

  it('停对台阶：小车落台、拿分并带完美奖励，然后换下一趟', () => {
    render(<ToneSlide onFinish={() => {}} level={LV} />);
    click('step-' + rounds[0].card.tone);
    expect(q('step-' + rounds[0].card.tone)!.getAttribute('data-landed')).toBe('1');
    expect(q('tone-tip')!.textContent).toContain('停对了');
    expect(q('tone-score')!.querySelector('.tabular-nums')!.textContent).toBe(
      String(simScore([true]))
    );
    advance(900);
    expect(q('tone-count')!.getAttribute('data-count')).toBe('1');
    const score = Number(q('tone-score')!.querySelector('.tabular-nums')!.textContent);
    expect(score).toBe(simScore([true]) + TONE_PERFECT_BONUS);
    expect(q('step-' + rounds[0].card.tone)!.getAttribute('data-landed')).toBe('0');
  });

  it('停错台阶：油少一格，趟数不动，提示去看读音', () => {
    render(<ToneSlide onFinish={() => {}} level={LV} />);
    const wrong = rounds[0].card.tone === 1 ? 2 : 1;
    click('step-' + wrong);
    expect(q('lube-count')!.getAttribute('data-count')).toBe(String(cfg.lube - 1));
    expect(q('tone-count')!.getAttribute('data-count')).toBe('0');
    expect(q('step-' + wrong)!.getAttribute('data-landed')).toBe('0');
    expect(q('tone-tip')!.textContent).toContain('这一级不对');
    advance(1200);
    click('step-' + rounds[0].card.tone);
    advance(900);
    expect(q('tone-count')!.getAttribute('data-count')).toBe('1');
  });

  it('全部滑完：按剩余油加分，只结算一次', () => {
    const onFinish = vi.fn();
    render(<ToneSlide onFinish={onFinish} level={LV} />);
    const seq: boolean[] = [];
    for (const round of rounds) {
      click('step-' + round.card.tone);
      seq.push(true);
      advance(900);
    }
    advance(900);
    expect(q('tone-result')!.textContent).toContain('滑梯收工');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expected =
      simScore(seq) + rounds.length * TONE_PERFECT_BONUS + cfg.lube * TONE_WIN_LUBE_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expected);
  });

  it('油用光就收工，只结算一次', () => {
    const onFinish = vi.fn();
    render(<ToneSlide onFinish={onFinish} level={LV} />);
    const wrong = rounds[0].card.tone === 1 ? 2 : 1;
    for (let i = 0; i < cfg.lube; i += 1) {
      click('step-' + wrong);
      advance(500);
    }
    advance(1800);
    expect(q('tone-result')!.textContent).toContain('卡住');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(simScore(new Array(cfg.lube).fill(false)));
  });
});

// 练习局（组件层重排）：这一批游戏没在规则层加 focus 参数，而是组件挂载后
// 按 URL 里的 focus 把题序重排一遍 —— 这条用例防止「参数加了、组件没接上」。
describe('声调滑梯 · 只练这一类', () => {
  it('URL 带 focus 时，第一趟就是这一声', () => {
    window.history.replaceState(
      {},
      '',
      '/games/tone-slide?seed=' + SEED + '&focus=' + encodeURIComponent('第 3 声')
    );
    const focused = focusRounds(rounds, slideTag);
    expect(focused[0].card.tone).toBe(3);
    render(<ToneSlide onFinish={() => {}} level={LV} />);
    expect(q('tone-prompt')!.textContent).toContain(focused[0].card.char);
    expect(q('tone-count')!.getAttribute('data-count')).toBe('0');
  });
});
