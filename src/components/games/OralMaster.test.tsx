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

import OralMaster from '@/components/games/OralMaster';
import { genQ, TOTAL_SECONDS, BATTERY } from '@/lib/game-rules/oral-master';
import { makeRng } from '@/lib/ga-engine';

const SEED = 777;
const LV = 1;
const rng = makeRng(SEED);
const QUESTIONS = Array.from({ length: 12 }, () => genQ(rng, LV));

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function typeNumber(n: number) {
  for (const ch of String(n)) click('oral-key-' + ch);
}

function answer(n: number) {
  typeNumber(n);
  click('oral-submit');
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/games/oral-master?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('口算达人 · 口算电站 oral-master', () => {
  it('挂载即开工：首题来自 URL 种子，电量、倒计时、五格能量灯与数字键盘就位', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    expect(q('oral-question')!.textContent).toContain(QUESTIONS[0].prompt);
    expect(q('oral-answer')!.textContent).toBe('?');
    expect(q('oral-timer')!.getAttribute('data-count')).toBe(String(TOTAL_SECONDS));
    expect(q('oral-timer')!.textContent).toContain('60s');
    expect(q('oral-battery')!.textContent).toBe(String(BATTERY));
    expect(q('oral-pips')!.getAttribute('data-count')).toBe('0');
    expect(q('oral-pips')!.getAttribute('data-charged')).toBe('0');
    for (let i = 0; i < 5; i += 1) {
      expect(q('oral-pip-' + i)!.getAttribute('data-lit')).toBe('0');
    }
    expect(q('oral-score')!.textContent).toContain('0');
    expect(q('oral-pad')!.getAttribute('data-over')).toBe('0');
    for (let d = 0; d <= 9; d += 1) expect(q('oral-key-' + d)).toBeTruthy();
    expect(q('oral-back')).toBeTruthy();
    expect(q('oral-submit')).toBeTruthy();
    // 旧版多出来的「▶ 开始挑战」ready 屏已经去掉
    expect(document.body.textContent).not.toContain('开始挑战');
  });

  it('敲答案再按 ✓：答对 +10 并并网，连对点亮第一格能量灯，换下一题', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    const first = QUESTIONS[0];
    typeNumber(first.answer);
    expect(q('oral-answer')!.textContent).toBe(String(first.answer));
    expect(Number(q('oral-answer')!.getAttribute('data-length'))).toBe(String(first.answer).length);
    click('oral-submit');
    expect(q('oral-correct')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-wrong')!.getAttribute('data-count')).toBe('0');
    expect(q('oral-streak')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-score')!.textContent).toContain('10');
    expect(q('oral-pip-0')!.getAttribute('data-lit')).toBe('1');
    expect(q('oral-pip-1')!.getAttribute('data-lit')).toBe('0');
    expect(q('oral-pips')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-pop')!.textContent).toBe('+10');
    expect(q('oral-tip')!.textContent).toContain('并网成功');
    expect(q('oral-question')!.textContent).toContain(QUESTIONS[1].prompt);
    expect(q('oral-answer')!.textContent).toBe('?');
  });

  it('退格删掉敲错的数字，不提交空答案', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    click('oral-submit');
    expect(q('oral-correct')!.getAttribute('data-count')).toBe('0');
    click('oral-key-1');
    click('oral-key-2');
    expect(q('oral-answer')!.textContent).toBe('12');
    click('oral-back');
    click('oral-back');
    expect(q('oral-answer')!.textContent).toBe('?');
    click('oral-submit');
    expect(q('oral-wrong')!.getAttribute('data-count')).toBe('0');
  });

  it('答错漏电：断连击、不得分，题目立刻回来找你', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    const first = QUESTIONS[0];
    answer(first.answer + 1);
    expect(q('oral-wrong')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-streak')!.getAttribute('data-count')).toBe('0');
    expect(q('oral-score')!.textContent).toContain('0');
    expect(q('oral-card')!.getAttribute('data-flash')).toBe('bad');
    expect(q('oral-tip')!.textContent).toContain('漏电');
    expect(q('oral-tip')!.textContent).toContain('1 道错题待重做');
    expect(q('oral-question')!.textContent).toContain(first.prompt);
    // 再答对同一题：连击从 1 重新起，依然只拿基础 +10
    answer(first.answer);
    expect(q('oral-correct')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-streak')!.getAttribute('data-count')).toBe('1');
    expect(q('oral-score')!.textContent).toContain('10');
  });

  it('连对点亮五格能量灯并过载，连击加成逐题涨到 +40 封顶', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    const gains = [10, 12, 14, 16, 18, 20];
    let score = 0;
    for (let i = 0; i < 6; i += 1) {
      const qq = QUESTIONS[i];
      answer(qq.answer);
      score += gains[i];
      expect(q('oral-score')!.textContent).toContain(String(score));
      expect(q('oral-pips')!.getAttribute('data-count')).toBe(String(Math.min(5, i + 1)));
      // 第 5 格刚点亮就算过载（满 5 格齿轮开始转）
      expect(q('oral-pips')!.getAttribute('data-charged')).toBe(i + 1 >= 5 ? '1' : '0');
    }
    expect(q('oral-pips')!.getAttribute('data-count')).toBe('5');
    expect(q('oral-pips')!.getAttribute('data-charged')).toBe('1');
    expect(q('oral-generator')!.getAttribute('data-charged')).toBe('1');
    expect(q('oral-streak')!.getAttribute('data-count')).toBe('6');
  });

  it('60 秒到点自动结算一次，键盘锁死', () => {
    const onFinish = vi.fn();
    render(<OralMaster onFinish={onFinish} level={LV} />);
    answer(QUESTIONS[0].answer);
    expect(onFinish).not.toHaveBeenCalled();
    advance((TOTAL_SECONDS - 1) * 1000);
    expect(onFinish).not.toHaveBeenCalled();
    expect(q('oral-timer')!.getAttribute('data-count')).toBe('1');
    advance(1000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    expect(q('oral-pad')!.getAttribute('data-over')).toBe('1');
    expect((q('oral-submit') as HTMLButtonElement).disabled).toBe(true);
    advance(5000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('60 秒结算前作答：倒计时按真实时间走，不会因为按键重渲染被重置', () => {
    render(<OralMaster onFinish={vi.fn()} level={LV} />);
    advance(700);
    click('oral-key-1');
    click('oral-back');
    advance(400);
    expect(q('oral-timer')!.getAttribute('data-count')).toBe('59');
  });
});
