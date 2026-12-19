import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CountBoard } from './CountBoard';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

/**
 * 数数板：答案必须是「点出来的」，所以这里守的是计数语义 ——
 * 序号按点击顺序、取消后重排、确认回传数出来的个数。
 */
describe('CountBoard', () => {
  it('初始一颗都没数，确认键不可点', () => {
    render(<CountBoard count={7} onCommit={() => {}} />);
    expect(screen.getAllByTestId(/^count-star-/)).toHaveLength(7);
    expect(screen.getByTestId('count-total').dataset.count).toBe('0');
    expect((screen.getByTestId('count-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('按点击顺序编号，确认回传数出来的个数', () => {
    const onCommit = vi.fn();
    render(<CountBoard count={5} onCommit={onCommit} />);
    fireEvent.click(screen.getByTestId('count-star-2'));
    fireEvent.click(screen.getByTestId('count-star-0'));
    fireEvent.click(screen.getByTestId('count-star-4'));
    expect(screen.getByTestId('count-star-2').textContent).toBe('1');
    expect(screen.getByTestId('count-star-0').textContent).toBe('2');
    expect(screen.getByTestId('count-star-4').textContent).toBe('3');
    expect(screen.getByTestId('count-star-1').dataset.counted).toBe('0');
    expect(screen.getByTestId('count-total').dataset.count).toBe('3');
    fireEvent.click(screen.getByTestId('count-confirm'));
    expect(onCommit).toHaveBeenCalledWith(3);
  });

  it('取消一颗后，后面的序号自动往前补', () => {
    render(<CountBoard count={4} onCommit={() => {}} />);
    fireEvent.click(screen.getByTestId('count-star-0'));
    fireEvent.click(screen.getByTestId('count-star-1'));
    fireEvent.click(screen.getByTestId('count-star-2'));
    fireEvent.click(screen.getByTestId('count-star-0')); // 取消第一颗
    expect(screen.getByTestId('count-star-0').dataset.counted).toBe('0');
    expect(screen.getByTestId('count-star-1').textContent).toBe('1');
    expect(screen.getByTestId('count-star-2').textContent).toBe('2');
    expect(screen.getByTestId('count-total').dataset.count).toBe('2');
  });

  it('重数清空全部计数', () => {
    render(<CountBoard count={3} onCommit={() => {}} />);
    fireEvent.click(screen.getByTestId('count-star-1'));
    fireEvent.click(screen.getByTestId('count-reset'));
    expect(screen.getByTestId('count-total').dataset.count).toBe('0');
    expect((screen.getByTestId('count-confirm') as HTMLButtonElement).disabled).toBe(true);
  });
});
