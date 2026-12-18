import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import StoryFork from './StoryFork';
import { judgeAnswer } from '@/lib/ga-engine';
import {
  STORY_BASE_SCORE,
  STORY_PERFECT_BONUS,
  STORY_STREAK_BONUS,
  STORY_WIN_LOOK_BONUS,
  buildStoryRun,
  storyConfig,
} from '@/lib/game-rules/story-fork';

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
  speakPinyin: vi.fn(),
  playTts: vi.fn(),
  playTtsEnd: vi.fn(),
}));

const SEED = 2026;
const LV = 1;
const ROUNDS = buildStoryRun(SEED, LV);
const CFG = storyConfig(LV);

function simScore(seq: boolean[]) {
  let score = 0;
  let streak = 0;
  for (const ok of seq) {
    const got = judgeAnswer({
      ok: ok ? 'correct' : 'wrong',
      streak,
      base: STORY_BASE_SCORE,
      bonusPerStreak: STORY_STREAK_BONUS,
    });
    score += got.scoreDelta;
    streak = got.streak;
  }
  return score;
}

function q(testId: string) {
  return screen.getByTestId(testId);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function count(sel: string) {
  return document.querySelectorAll(sel).length;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/story-fork?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StoryFork 故事岔路', () => {
  it('开局摆出场景、三个回看与第一个问题', () => {
    const onFinish = vi.fn();
    render(<StoryFork onFinish={onFinish} level={LV} />);
    expect(q('look-count').dataset.count).toBe(String(CFG.looks));
    expect(q('step-count').dataset.count).toBe('0');
    expect(q('scene').textContent).toBe(ROUNDS[0].scene);
    expect(q('order').textContent).toContain('第 1 处');
    expect(count('[data-ok]')).toBe(CFG.options);
    expect(q('fork-tip').textContent).toContain('最靠得住');
  });

  it('选对一处：加分、提示走对、半秒后进下一处', () => {
    const onFinish = vi.fn();
    render(<StoryFork onFinish={onFinish} level={LV} />);
    fireEvent.click(q('choice-' + ROUNDS[0].answer));
    const gained = simScore([true]) + STORY_PERFECT_BONUS;
    expect(q('fork-score').textContent).toBe(String(gained));
    expect(q('fork-tip').textContent).toContain('站得住');
    advance(760);
    expect(q('step-count').dataset.count).toBe('1');
    expect(q('order').textContent).toContain('第 2 处');
  });

  it('选错一处：回看少一次、故事不走、提示再看一遍', () => {
    const onFinish = vi.fn();
    render(<StoryFork onFinish={onFinish} level={LV} />);
    const wrong = (ROUNDS[0].answer + 1) % CFG.options;
    fireEvent.click(q('choice-' + wrong));
    expect(q('look-count').dataset.count).toBe(String(CFG.looks - 1));
    expect(q('fork-tip').textContent).toContain('走偏');
    advance(1200);
    expect(q('step-count').dataset.count).toBe('0');
    fireEvent.click(q('choice-' + ROUNDS[0].answer));
    expect(q('step-count').dataset.count).toBe('0');
    expect(q('fork-tip').textContent).toContain('站得住');
  });

  it('全部选对：结算加分、回调一次且分数对得上', () => {
    const onFinish = vi.fn();
    render(<StoryFork onFinish={onFinish} level={LV} />);
    for (let i = 0; i < ROUNDS.length; i += 1) {
      fireEvent.click(q('choice-' + ROUNDS[i].answer));
      advance(800);
    }
    expect(q('fork-result').textContent).toContain('案子讲清楚了');
    advance(700);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expectScore =
      simScore(ROUNDS.map(() => true)) +
      ROUNDS.length * STORY_PERFECT_BONUS +
      CFG.looks * STORY_WIN_LOOK_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expectScore);
  });

  it('回看次数用完：故事停住、回调一次', () => {
    const onFinish = vi.fn();
    render(<StoryFork onFinish={onFinish} level={LV} />);
    const wrong = (ROUNDS[0].answer + 1) % CFG.options;
    for (let i = 0; i < CFG.looks; i += 1) {
      fireEvent.click(q('choice-' + wrong));
      advance(500);
    }
    advance(900);
    expect(q('fork-result').textContent).toContain('回看次数用完了');
    advance(800);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
