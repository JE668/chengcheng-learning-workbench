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
  speakPinyin: vi.fn(),
  speakEn: vi.fn(),
  speakZh: vi.fn(),
  playTts: vi.fn(),
  playTtsEnd: vi.fn(),
}));

import PinyinSpell from '@/components/games/PinyinSpell';
import { makeRng } from '@/lib/ga-engine';
import { makeQ, LEVEL_TIME, Q } from '@/lib/game-rules/pinyin-spell';

const SEED = 777;
const LV = 1;

function plan(n: number): Q[] {
  const rng = makeRng(SEED);
  return Array.from({ length: n }, () => makeQ(rng));
}

const q = (id: string) =>
  document.querySelector('[data-testid=' + JSON.stringify(id) + ']') as HTMLElement | null;
const text = (id: string) => q(id)?.textContent ?? '';
const count = (id: string) => q(id)?.getAttribute('data-count');

/** 在拼音积木台上找一块指定字母的积木。 */
function block(prefix: string, letter: string) {
  return Array.from(document.querySelectorAll('[data-testid^="' + prefix + '"]')).find(
    (el) => el.getAttribute('data-letter') === letter
  ) as HTMLElement | undefined;
}

/** 先点声母积木、再点韵母积木：两块凑齐就自动交卷。 */
function assemble(init: string, final: string) {
  const a = block('pb-init-', init);
  const b = block('pb-final-', final);
  expect(a).toBeTruthy();
  expect(b).toBeTruthy();
  fireEvent.click(a!);
  fireEvent.click(b!);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/games/pinyin-spell?seed=' + SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

describe('拼音拼拼拼 pinyin-spell', () => {
  it('首帧就位：x ＋ iān、第 1 题第 1 声、声母 3 块韵母 4 块都在', () => {
    const r = plan(1)[0];
    render(<PinyinSpell onFinish={vi.fn()} level={LV} />);
    expect(q('pinyin-spell')).not.toBeNull();
    expect(count('ps-round')).toBe('0');
    expect(text('ps-round')).toContain('第 1 题');
    expect(text('ps-kind')).toBe('第 1 声');
    expect(text('ps-prompt')).toBe(r.init + ' ＋ ' + r.toneFinal + ' ＝ ?');
    expect(q('pinyin-blocks')).not.toBeNull();
    expect(document.querySelectorAll('[data-testid^="pb-init-"][data-letter]').length).toBe(3);
    expect(document.querySelectorAll('[data-testid^="pb-final-"][data-letter]').length).toBe(4);
    expect(block('pb-init-', r.init)).toBeTruthy();
    expect(block('pb-final-', r.toneFinal)).toBeTruthy();
    expect(q('ps-feedback')).toBeNull();
    expect(q('ga-battery')!.textContent).toContain('10');
    expect(q('ga-hud')!.textContent).toContain(LEVEL_TIME[LV - 1] + 's');
  });

  it('挑 x 和 iān 拼出 xiān：+10 回电，报出拼对的音节，积木台换新', () => {
    const rs = plan(2);
    const onFinish = vi.fn();
    render(<PinyinSpell onFinish={onFinish} level={LV} />);
    assemble(rs[0].init, rs[0].toneFinal);
    expect(q('ps-feedback')!.getAttribute('data-ok')).toBe('1');
    expect(text('ps-feedback')).toContain('拼对了 xiān');
    expect(text('ps-pop')).toBe('+10');
    expect(q('ga-score')!.textContent).toContain('积分 10');
    expect(q('ga-battery')!.textContent).toContain('9.5');
    expect(count('ps-round')).toBe('1');
    expect(text('ps-round')).toContain('第 2 题');
    expect(text('ps-prompt')).toBe(rs[1].init + ' ＋ ' + rs[1].toneFinal + ' ＝ ?');
    // 新一题的积木台是全新的：两个槽都空着
    expect(q('pb-init-slot')!.getAttribute('data-filled')).toBe('0');
    expect(q('pb-final-slot')!.getAttribute('data-filled')).toBe('0');
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('拼成候选但声调选错（xiǎn）：报出正确答案 xiān 与例字、不加分、耗 1 格电', () => {
    const r = plan(1)[0];
    render(<PinyinSpell onFinish={vi.fn()} level={LV} />);
    const wrongFinal = r.options.map((o) => o.slice(r.init.length)).find((f) => f !== r.toneFinal)!;
    assemble(r.init, wrongFinal);
    expect(q('ps-feedback')!.getAttribute('data-ok')).toBe('0');
    expect(text('ps-feedback')).toContain('正确答案是 ' + r.target);
    expect(text('ps-feedback')).toContain('（' + r.han[r.t] + '）');
    expect(q('ps-pop')).toBeNull();
    expect(q('ga-score')!.textContent).toContain('积分 0');
    expect(q('ga-battery')!.textContent).toContain('9');
    expect(q('ga-battery')!.textContent).not.toContain('9.5');
    expect(count('ps-round')).toBe('1');
  });

  it('连续拼错十题电量耗尽：结算一次得 0 分、积木台锁定并亮起没电提示', () => {
    const rs = plan(10);
    const onFinish = vi.fn();
    render(<PinyinSpell onFinish={onFinish} level={LV} />);
    for (const r of rs) {
      const wrongFinal = r.options
        .map((o) => o.slice(r.init.length))
        .find((f) => f !== r.toneFinal)!;
      assemble(r.init, wrongFinal);
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(0);
    expect(q('ps-low')).not.toBeNull();
    expect(count('ps-round')).toBe('10');
    const first = document.querySelector('button[data-testid^="pb-init-"]') as HTMLButtonElement;
    expect(first).not.toBeNull();
    expect(first.disabled).toBe(true);
  });

  it('倒计时到点自动结算：79 秒还在跑，80 秒结算一次并带上已得分', () => {
    const r = plan(1)[0];
    const onFinish = vi.fn();
    render(<PinyinSpell onFinish={onFinish} level={LV} />);
    assemble(r.init, r.toneFinal);
    act(() => {
      vi.advanceTimersByTime((LEVEL_TIME[LV - 1] - 1) * 1000);
    });
    expect(onFinish).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(10);
    const first = document.querySelector('button[data-testid^="pb-init-"]') as HTMLButtonElement;
    expect(first.disabled).toBe(true);
  });
});
