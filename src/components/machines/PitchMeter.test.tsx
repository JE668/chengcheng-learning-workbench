import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react';

import { PitchMeter } from '@/components/machines/PitchMeter';

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

beforeEach(() => {
  // jsdom 默认没有麦克风接口 —— 正是要验的降级路径
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('音高尺 PitchMeter', () => {
  it('首帧给出麦克风按钮、提示语和空波形', () => {
    render(<PitchMeter onResult={vi.fn()} />);
    expect(q('pitch-meter')).toBeTruthy();
    expect(q('pitch-start')!.textContent).toContain('我念一遍');
    expect(q('pitch-hint')!.textContent).toContain('对着麦克风');
    expect(q('pitch-wave')!.getAttribute('points')).toBeTruthy();
    expect(q('pitch-result')!.getAttribute('data-tone')).toBe('');
  });

  it('浏览器没有麦克风接口：给降级提示并回调 null，不崩', async () => {
    const onResult = vi.fn();
    render(<PitchMeter onResult={onResult} />);
    fireEvent.click(q('pitch-start')!);
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
    expect(q('pitch-hint')!.textContent).toContain('没有麦克风接口');
    expect(q('pitch-skip')).toBeTruthy();
  });

  it('权限被拒：提示去弹窗点允许，回调 null', async () => {
    const onResult = vi.fn();
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          throw new Error('NotAllowedError');
        }),
      },
    });
    render(<PitchMeter onResult={onResult} />);
    fireEvent.click(q('pitch-start')!);
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
    expect(q('pitch-hint')!.textContent).toContain('允许');
  });

  it('disabled 时按钮不可点', () => {
    render(<PitchMeter disabled onResult={vi.fn()} />);
    expect((q('pitch-start') as HTMLButtonElement).disabled).toBe(true);
  });
});
