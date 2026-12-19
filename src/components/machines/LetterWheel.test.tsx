import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LetterWheel } from './LetterWheel';

vi.mock('@/lib/sfx', () => ({ sfxClick: vi.fn() }));

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

describe('LetterWheel', () => {
  it('首帧指针指在第一个字母，26 个字母块都挂在轮盘上', () => {
    render(<LetterWheel letters={UPPER} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('A');
    const blocks = document.querySelectorAll('[data-testid^="wheel-letter-"]');
    expect(blocks.length).toBe(26);
    expect((screen.getByTestId('wheel-letter-0') as HTMLElement).dataset.active).toBe('1');
    expect((screen.getByTestId('wheel-letter-1') as HTMLElement).dataset.active).toBe('0');
  });

  it('▶ 一格一格往后转，◀ 能转回来', () => {
    render(<LetterWheel letters={UPPER} onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByTestId('wheel-next'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('B');
    fireEvent.click(screen.getByTestId('wheel-next'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('C');
    fireEvent.click(screen.getByTestId('wheel-prev'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('B');
  });

  it('从 A 往回转会绕到最后（Z）', () => {
    render(<LetterWheel letters={UPPER} onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByTestId('wheel-prev'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('Z');
  });

  it('直接点轮盘上的字母就跳过去，确认回传那个字母', () => {
    const onAnswer = vi.fn();
    render(<LetterWheel letters={UPPER} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByTestId('wheel-letter-5'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('F');
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('wheel-confirm'));
    expect(onAnswer).toHaveBeenCalledWith('F');
  });

  it('锁住以后既不能转也不能确认', () => {
    const onAnswer = vi.fn();
    render(<LetterWheel letters={UPPER} locked onAnswer={onAnswer} />);
    fireEvent.click(screen.getByTestId('wheel-next'));
    expect(screen.getByTestId('wheel-current').getAttribute('data-letter')).toBe('A');
    fireEvent.click(screen.getByTestId('wheel-confirm'));
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
