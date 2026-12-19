import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';

vi.mock('@/lib/drum', () => ({
  playDrum: vi.fn(),
  DRUM_FREQ: [523.25, 440, 349.23, 293.66],
}));

import { DrumPad } from '@/components/machines/DrumPad';
import { playDrum } from '@/lib/drum';

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

beforeEach(() => {
  vi.mocked(playDrum).mockClear();
});

afterEach(() => cleanup());

describe('萌可鼓 DrumPad', () => {
  it('默认四只鼓，每只都有名字和脸', () => {
    render(<DrumPad onHit={vi.fn()} />);
    expect(q('drum-pad')).toBeTruthy();
    const pads = document.querySelectorAll('[data-testid^="drum-pad-"]');
    expect(pads).toHaveLength(4);
    expect(pads[0].getAttribute('aria-label')).toContain('嘟嘟');
    expect(pads[3].getAttribute('aria-label')).toContain('叮叮');
  });

  it('敲一只鼓：先出声再回调，下标原样传出', () => {
    const onHit = vi.fn();
    render(<DrumPad onHit={onHit} />);
    fireEvent.click(q('drum-pad-2')!);
    expect(playDrum).toHaveBeenCalledWith(2);
    expect(onHit).toHaveBeenCalledWith(2);
  });

  it('lit 指定的鼓带亮环标记，其它为 0', () => {
    const { rerender } = render(<DrumPad lit={1} onHit={vi.fn()} />);
    expect(q('drum-pad-1')!.getAttribute('data-lit')).toBe('1');
    expect(q('drum-pad-0')!.getAttribute('data-lit')).toBe('0');
    rerender(<DrumPad lit={null} onHit={vi.fn()} />);
    expect(q('drum-pad-1')!.getAttribute('data-lit')).toBe('0');
  });

  it('disabled 时不回调，也不会漏掉声音', () => {
    const onHit = vi.fn();
    render(<DrumPad disabled onHit={onHit} />);
    fireEvent.click(q('drum-pad-0')!);
    expect(onHit).not.toHaveBeenCalled();
  });
});
