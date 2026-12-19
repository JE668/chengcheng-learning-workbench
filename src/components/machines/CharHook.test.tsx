import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CharHook } from './CharHook';
import { charPool } from '@/lib/game-rules/word-chain';

vi.mock('@/lib/sfx', () => ({ sfxClick: vi.fn() }));

const HEAD = '风';
const CORRECT = '风筝';
const POOL = charPool(HEAD, CORRECT);

function blocks(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll('[data-testid^="hook-char-"]')).filter(
    (el) => !!(el as HTMLElement).dataset.letter
  ) as HTMLButtonElement[];
}

describe('CharHook', () => {
  it('尾字挂在钩子左边，右边留空，字块里一定有正确的那一个', () => {
    render(<CharHook head={HEAD} correct={CORRECT} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('hook-slot').getAttribute('data-filled')).toBe('0');
    expect(screen.getByTestId('char-hook').textContent).toContain(HEAD);
    // 机关会确定性洗牌，所以只比集合，不比顺序
    expect(
      blocks()
        .map((b) => b.dataset.letter)
        .sort()
    ).toEqual(POOL.slice().sort());
    expect(POOL[0]).toBe(CORRECT.slice(1));
  });

  it('挂上正确的字就回传整词，槽位填上不再换', () => {
    const onAnswer = vi.fn();
    render(<CharHook head={HEAD} correct={CORRECT} onAnswer={onAnswer} />);
    fireEvent.click(blocks().find((b) => b.dataset.letter === CORRECT.slice(1))!);
    expect(onAnswer).toHaveBeenCalledWith(CORRECT);
    expect(screen.getByTestId('hook-slot').textContent).toBe(CORRECT.slice(1));
    expect(screen.getByTestId('hook-slot').getAttribute('data-filled')).toBe('1');
    onAnswer.mockClear();
    fireEvent.click(blocks()[0]);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('挂错也把组合交出去，由游戏判对错', () => {
    const onAnswer = vi.fn();
    render(<CharHook head={HEAD} correct={CORRECT} onAnswer={onAnswer} />);
    const wrong = blocks().find((b) => b.dataset.letter !== CORRECT.slice(1))!;
    fireEvent.click(wrong);
    expect(onAnswer).toHaveBeenCalledWith(HEAD + wrong.dataset.letter);
    expect(screen.getByTestId('hook-slot').textContent).toBe(wrong.dataset.letter);
  });

  it('锁住以后挂不上', () => {
    const onAnswer = vi.fn();
    render(<CharHook head={HEAD} correct={CORRECT} locked onAnswer={onAnswer} />);
    fireEvent.click(blocks()[0]);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByTestId('hook-slot').getAttribute('data-filled')).toBe('0');
  });
});
