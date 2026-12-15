import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen, act } from '@testing-library/react';

const { cancelTts } = vi.hoisted(() => ({ cancelTts: vi.fn() }));
vi.mock('@/lib/speak', () => ({ cancelTts }));

import { useTtsMuted, TTS_MUTED_KEY, LEGACY_TTS_MUTED_KEY } from './use-tts-muted';
import { TtsMuteButton } from '@/components/study/TtsMuteButton';

function Harness() {
  const { muted, ready, toggleMuted } = useTtsMuted();
  return (
    <>
      <span data-testid="ready">{ready ? '1' : '0'}</span>
      <TtsMuteButton muted={muted} onToggle={toggleMuted} />
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  cancelTts.mockClear();
});

afterEach(() => cleanup());

describe('useTtsMuted · 全局语音静音', () => {
  it('默认不静音，挂载后 ready 变 true', () => {
    render(<Harness />);
    const btn = screen.getByRole('button');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(btn.textContent).toContain('语音开');
    expect(screen.getByTestId('ready').textContent).toBe('1');
  });

  it('点一下静音：写 localStorage 并立即 cancelTts 停掉正在读的语音', () => {
    render(<Harness />);
    const btn = screen.getByRole('button');
    act(() => {
      fireEvent.click(btn);
    });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(btn.textContent).toContain('语音关');
    expect(localStorage.getItem(TTS_MUTED_KEY)).toBe('1');
    expect(cancelTts).toHaveBeenCalledTimes(1);
  });

  it('重挂载后记住静音设置', () => {
    localStorage.setItem(TTS_MUTED_KEY, '1');
    render(<Harness />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  it('兼容老键 cc:algorithm:muted（老用户之前关过的语音不会又响）', () => {
    localStorage.setItem(LEGACY_TTS_MUTED_KEY, '1');
    render(<Harness />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  it('再点一下打开语音：不调 cancelTts，写入 0', () => {
    localStorage.setItem(TTS_MUTED_KEY, '1');
    render(<Harness />);
    act(() => {
      fireEvent.click(screen.getByRole('button'));
    });
    expect(localStorage.getItem(TTS_MUTED_KEY)).toBe('0');
    expect(cancelTts).not.toHaveBeenCalled();
  });
});
