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
  speakPinyin: vi.fn(),
  praise: vi.fn(),
  playTts: vi.fn(() => Promise.resolve()),
  playTtsEnd: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/lib/drum', () => ({
  playDrum: vi.fn(),
  DRUM_FREQ: [523.25, 440, 349.23, 293.66],
}));

import SoundMemory from '@/components/games/SoundMemory';
import { playDrum } from '@/lib/drum';
import { makeRng, judgeAnswer } from '@/lib/ga-engine';
import { TOTAL_ROUNDS, PAD_COUNT, makeSeq } from '@/lib/game-rules/sound-memory';

const SEED = 4321;
const LV = 1;
const baseLen = 3;

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 回放是 async 循环，推进定时器后要等微任务把 playing 放回 false */
async function advanceAsync(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** 与服务端同口径：scoreAnswer(base=20, bonusPerStreak=5) */
function simScore(seqOk: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seqOk) {
    const r = judgeAnswer({ ok: ok ? 'correct' : 'wrong', streak, base: 20 });
    streak = r.streak;
    score += r.scoreDelta;
  }
  return score;
}

/** 敲完一串（按给定鼓点顺序） */
function tapAll(list: number[]) {
  for (const pad of list) fireEvent.click(q('drum-pad-' + pad)!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(playDrum).mockClear();
  window.history.replaceState({}, '', '/games/sound-memory?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('声音记忆 sound-memory · 萌可鼓', () => {
  it('首帧摆出四只萌可鼓，输入区是提示语，提交按钮不能点', () => {
    render(<SoundMemory onFinish={vi.fn()} level={LV} />);
    expect(document.querySelectorAll('[data-testid^="drum-pad-"]')).toHaveLength(PAD_COUNT);
    expect(q('drum-input')!.textContent).toContain('按顺序敲下面的鼓');
    expect((q('drum-submit') as HTMLButtonElement).disabled).toBe(true);
  });

  it('按顺序敲对：每敲一下记一只萌可，提交后过关并清空输入', () => {
    render(<SoundMemory onFinish={vi.fn()} level={LV} />);
    const seq = makeSeq(makeRng(SEED), baseLen);
    tapAll(seq);
    expect(q('drum-input')!.textContent).not.toContain('按顺序敲下面的鼓');
    expect((q('drum-submit') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(q('drum-submit')!);
    expect(q('ga-score')!.textContent).toContain(String(simScore([true])));
    advance(1100);
    expect(q('drum-input')!.textContent).toContain('按顺序敲下面的鼓');
  });

  it('敲错顺序：提交后提示再听一次，输入清空且这一关不前进', () => {
    render(<SoundMemory onFinish={vi.fn()} level={LV} />);
    const seq = makeSeq(makeRng(SEED), baseLen);
    tapAll([(seq[0] + 1) % PAD_COUNT, ...seq.slice(1)]);
    fireEvent.click(q('drum-submit')!);
    expect(q('ga-hud')!.textContent).toContain('1/5');
    advance(1600);
    expect(q('drum-input')!.textContent).toContain('按顺序敲下面的鼓');
  });

  it('五关全对：onFinish 只调一次，分数与重放同口径', async () => {
    const onFinish = vi.fn();
    render(<SoundMemory onFinish={onFinish} level={LV} />);
    const rng = makeRng(SEED);
    let current = makeSeq(rng, baseLen);
    for (let r = 0; r < TOTAL_ROUNDS; r += 1) {
      tapAll(current);
      fireEvent.click(q('drum-submit')!);
      await advanceAsync(1100);
      if (r + 1 < TOTAL_ROUNDS) {
        // 换关后会自动回放一遍（亮灯 + 出声），回放期间鼓是禁用的，等它放完
        await advanceAsync(3200);
        current = makeSeq(rng, baseLen + Math.floor((r + 1) / 2));
      }
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(
      simScore(Array.from({ length: TOTAL_ROUNDS }, () => true))
    );
  });
});
