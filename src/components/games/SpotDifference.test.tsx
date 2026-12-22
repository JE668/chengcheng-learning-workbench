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
  speakZh: vi.fn(),
  praise: vi.fn(),
  speakEn: vi.fn(),
  playTts: vi.fn(),
  playTtsEnd: vi.fn(),
}));

import SpotDifference from '@/components/games/SpotDifference';
import { speakZh, praise } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { TOTAL_ROUNDS, BATTERY, makeRound, Round } from '@/lib/game-rules/spot-difference';

const SEED = 777;
const LV = 1;
const ROUNDS: Round[] = (() => {
  const rng = makeRng(SEED);
  return Array.from({ length: TOTAL_ROUNDS }, () => makeRound(rng, LV));
})();

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;

function click(id: string) {
  fireEvent.click(q(id)!);
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/spot-difference?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('火眼金睛找不同 · 侦探社 spot-difference', () => {
  it('首帧就位：6 案进度、电量 10、两张现场照片的格子都来自 URL 种子', () => {
    render(<SpotDifference onFinish={vi.fn()} level={LV} />);
    expect(q('spot-round')!.getAttribute('data-count')).toBe('0');
    expect(q('spot-round')!.textContent).toContain('1 / 6');
    expect(q('spot-mistakes')!.getAttribute('data-count')).toBe('0');
    expect(q('spot-battery')!.getAttribute('data-count')).toBe(String(BATTERY));
    expect(q('spot-pips')!.getAttribute('data-count')).toBe('0');
    for (let k = 0; k < TOTAL_ROUNDS; k += 1) {
      expect(q('spot-pip-' + k)!.getAttribute('data-found')).toBe('0');
    }
    const r0 = ROUNDS[0];
    expect(q('spot-panel-l')).not.toBeNull();
    expect(q('spot-panel-r')).not.toBeNull();
    for (let i = 0; i < r0.left.length; i += 1) {
      expect(q('spot-l-' + i)!.textContent).toContain(r0.left[i]);
      expect(q('spot-r-' + i)!.textContent).toContain(r0.right[i]);
      expect(q('spot-l-' + i)!.getAttribute('data-found')).toBe('0');
    }
    expect(q('spot-banner')).toBeNull();
    expect(q('spot-tip')).toBeNull();
  });

  it('点中不一样的那一格：两边一起圈绿、报分、静态表扬一句，1.2 秒后换下一案', () => {
    const onFinish = vi.fn();
    render(<SpotDifference onFinish={onFinish} level={LV} />);
    const diff = ROUNDS[0].diff;
    click('spot-l-' + diff);
    expect(q('spot-banner')).not.toBeNull();
    expect(q('spot-banner')!.textContent).toContain('找到了');
    expect(q('spot-pop')!.textContent).toContain('+10');
    expect(q('spot-l-' + diff)!.getAttribute('data-found')).toBe('1');
    expect(q('spot-r-' + diff)!.getAttribute('data-found')).toBe('1');
    expect(praise).toHaveBeenCalledTimes(1);
    expect(speakZh).not.toHaveBeenCalled();
    // 找到后的冷却期里再点别的格子不算数
    const other = (diff + 1) % ROUNDS[0].left.length;
    click('spot-l-' + other);
    expect(q('spot-mistakes')!.getAttribute('data-count')).toBe('0');
    expect(onFinish).not.toHaveBeenCalled();
    advance(1200);
    expect(q('spot-round')!.getAttribute('data-count')).toBe('1');
    expect(q('spot-round')!.textContent).toContain('2 / 6');
    expect(q('spot-pip-0')!.getAttribute('data-found')).toBe('1');
    expect(q('spot-pip-1')!.getAttribute('data-found')).toBe('0');
    expect(q('spot-banner')).toBeNull();
    const r1 = ROUNDS[1];
    for (let i = 0; i < r1.left.length; i += 1) {
      expect(q('spot-l-' + i)!.textContent).toContain(r1.left[i]);
      expect(q('spot-l-' + i)!.getAttribute('data-found')).toBe('0');
    }
  });

  it('点错一格：耗 1 点电、看错 +1、格子抖一下并给提示，案子不换；随后点对仍能破案', () => {
    render(<SpotDifference onFinish={vi.fn()} level={LV} />);
    const diff = ROUNDS[0].diff;
    const wrong = (diff + 1) % ROUNDS[0].left.length;
    click('spot-r-' + wrong);
    expect(q('spot-mistakes')!.getAttribute('data-count')).toBe('1');
    expect(q('spot-battery')!.getAttribute('data-count')).toBe(String(BATTERY - 1));
    expect(q('spot-r-' + wrong)!.getAttribute('data-shake')).toBe('1');
    expect(q('spot-tip')!.textContent).toContain('一模一样');
    expect(q('spot-banner')).toBeNull();
    expect(speakZh).toHaveBeenCalledTimes(1);
    advance(600);
    expect(q('spot-r-' + wrong)!.getAttribute('data-shake')).toBe('0');
    // 提示还在，但案子仍是第 1 案
    expect(q('spot-tip')).not.toBeNull();
    expect(q('spot-round')!.getAttribute('data-count')).toBe('0');
    advance(600);
    expect(q('spot-round')!.getAttribute('data-count')).toBe('0');
    click('spot-l-' + diff);
    expect(q('spot-banner')).not.toBeNull();
    expect(q('spot-tip')).toBeNull();
  });

  it('看错语音 1.2 秒内最多一句：连点不会叠音', () => {
    render(<SpotDifference onFinish={vi.fn()} level={LV} />);
    const diff = ROUNDS[0].diff;
    const a = (diff + 1) % ROUNDS[0].left.length;
    const b = (diff + 2) % ROUNDS[0].left.length;
    click('spot-l-' + a);
    click('spot-l-' + b);
    expect(speakZh).toHaveBeenCalledTimes(1);
    expect(q('spot-mistakes')!.getAttribute('data-count')).toBe('2');
    expect(q('spot-battery')!.getAttribute('data-count')).toBe(String(BATTERY - 2));
    advance(1200);
    click('spot-l-' + a);
    expect(speakZh).toHaveBeenCalledTimes(2);
  });

  it('六案全破：每一案都换新照片，最后一次 1.2 秒后只结算一次，满分含连对奖励', () => {
    const onFinish = vi.fn();
    render(<SpotDifference onFinish={onFinish} level={LV} />);
    for (let k = 0; k < TOTAL_ROUNDS; k += 1) {
      const diff = ROUNDS[k].diff;
      click((k % 2 === 0 ? 'spot-r-' : 'spot-l-') + diff);
      expect(q('spot-banner')).not.toBeNull();
      expect(q('spot-round')!.getAttribute('data-count')).toBe(String(k));
      if (k < TOTAL_ROUNDS - 1) {
        advance(1200);
        expect(q('spot-round')!.getAttribute('data-count')).toBe(String(k + 1));
      }
    }
    expect(onFinish).not.toHaveBeenCalled();
    advance(1200);
    expect(onFinish).toHaveBeenCalledTimes(1);
    // judgeAnswer：base 10，连对第 n 题 +5×(n-1)
    expect(onFinish).toHaveBeenCalledWith(10 + 15 + 20 + 25 + 30 + 35);
    advance(3000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('看错把电量用完：本局立即结算，之后点格子不再计分、不再答题', () => {
    const onFinish = vi.fn();
    render(<SpotDifference onFinish={onFinish} level={LV} />);
    const diff = ROUNDS[0].diff;
    const wrong = (diff + 1) % ROUNDS[0].left.length;
    for (let k = 0; k < BATTERY; k += 1) click('spot-r-' + wrong);
    expect(q('spot-battery')!.getAttribute('data-count')).toBe('0');
    expect(q('spot-mistakes')!.getAttribute('data-count')).toBe(String(BATTERY));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('spot-r-' + wrong)).toHaveProperty('disabled', true);
    click('spot-l-' + diff);
    expect(q('spot-banner')).toBeNull();
    advance(5000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
