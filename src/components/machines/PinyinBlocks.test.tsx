import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PinyinBlocks } from './PinyinBlocks';

vi.mock('@/lib/sfx', () => ({ sfxClick: vi.fn() }));

const OPTIONS = ['bā', 'bá', 'bǎ', 'bà'];

function blocks(prefix: string): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll('[data-testid^="' + prefix + '"]')).filter(
    (el) => !!(el as HTMLElement).dataset.letter
  ) as HTMLButtonElement[];
}

describe('PinyinBlocks', () => {
  it('首帧两个槽位都空着，声母与韵母块里各有一块是题面给的', () => {
    render(<PinyinBlocks init="b" final="ǎ" options={OPTIONS} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('pb-init-slot').getAttribute('data-filled')).toBe('0');
    expect(screen.getByTestId('pb-final-slot').getAttribute('data-filled')).toBe('0');
    expect(blocks('pb-init-').map((b) => b.dataset.letter)).toContain('b');
    expect(blocks('pb-final-').map((b) => b.dataset.letter)).toContain('ǎ');
    expect(blocks('pb-final-').length).toBe(4);
  });

  it('声母韵母各挑一块，拼出候选音节就回传完整拼音', () => {
    const onAnswer = vi.fn();
    render(<PinyinBlocks init="b" final="ǎ" options={OPTIONS} onAnswer={onAnswer} />);
    fireEvent.click(blocks('pb-init-').find((b) => b.dataset.letter === 'b')!);
    expect(screen.getByTestId('pb-init-slot').textContent).toBe('b');
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.click(blocks('pb-final-').find((b) => b.dataset.letter === 'ǎ')!);
    expect(onAnswer).toHaveBeenCalledWith('bǎ');
  });

  it('拼成汉语里没有的音节就把积木弹回来，不交答案', () => {
    vi.useFakeTimers();
    const onAnswer = vi.fn();
    render(<PinyinBlocks init="b" final="ǎ" options={OPTIONS} onAnswer={onAnswer} />);
    const wrongInit = blocks('pb-init-').find(
      (b) => !!b.dataset.letter && b.dataset.letter !== 'b'
    )!;
    fireEvent.click(wrongInit);
    fireEvent.click(blocks('pb-final-').find((b) => b.dataset.letter === 'ǎ')!);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByTestId('pb-tip').textContent).toContain('换一块韵母');
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByTestId('pb-init-slot').getAttribute('data-filled')).toBe('0');
    vi.useRealTimers();
  });

  it('锁住以后既不能挑也不能交', () => {
    const onAnswer = vi.fn();
    render(<PinyinBlocks init="b" final="ǎ" options={OPTIONS} locked onAnswer={onAnswer} />);
    fireEvent.click(blocks('pb-init-')[0]);
    fireEvent.click(blocks('pb-final-')[0]);
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
