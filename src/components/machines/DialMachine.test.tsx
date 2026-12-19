import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DialMachine } from './DialMachine';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

/**
 * 拨号盘是「操作产生答案」的核心机关：刻度按数值排序，拨到哪格就答哪个数。
 * 这里守住三件事：初始位置、刻度→原选项下标、锁死状态。
 */
describe('DialMachine', () => {
  it('刻度按数值升序排列，初始停在中间格', () => {
    render(<DialMachine options={['7', '3', '11', '5']} onChoose={() => {}} />);
    const ticks = [0, 1, 2, 3].map((i) => screen.getByTestId('dial-tick-' + i));
    expect(ticks.map((t) => t.textContent)).toEqual(['3', '5', '7', '11']);
    // 4 格 → floor(3/2) = 1 → 值 5
    expect(screen.getByTestId('dial-value').textContent).toBe('5');
  });

  it('点刻度再确认，回传的是该数值在原 options 里的下标', () => {
    const onChoose = vi.fn();
    render(<DialMachine options={['7', '3', '11', '5']} onChoose={onChoose} />);
    fireEvent.click(screen.getByTestId('dial-tick-2')); // 值 7 → 原下标 0
    expect(screen.getByTestId('dial-value').textContent).toBe('7');
    fireEvent.click(screen.getByTestId('dial-confirm'));
    expect(onChoose).toHaveBeenCalledWith(0);
  });

  it('左右拨号逐格移动，到头不再越界', () => {
    render(<DialMachine options={['1', '2', '3']} onChoose={() => {}} />);
    const prev = screen.getByTestId('dial-prev');
    const next = screen.getByTestId('dial-next');
    fireEvent.click(next);
    expect(screen.getByTestId('dial-value').textContent).toBe('3');
    expect((next as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(prev);
    fireEvent.click(prev);
    expect(screen.getByTestId('dial-value').textContent).toBe('1');
    expect((prev as HTMLButtonElement).disabled).toBe(true);
  });

  it('locked 时不能再拨也不能确认', () => {
    const onChoose = vi.fn();
    render(<DialMachine options={['1', '2', '3']} locked onChoose={onChoose} />);
    fireEvent.click(screen.getByTestId('dial-tick-2'));
    fireEvent.click(screen.getByTestId('dial-confirm'));
    expect(onChoose).not.toHaveBeenCalled();
    expect((screen.getByTestId('dial-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('variant 决定配色，两种皮肤共用同一套 testid', () => {
    const { unmount } = render(<DialMachine options={['1', '2']} onChoose={() => {}} />);
    expect(screen.getByTestId('machine-dial').dataset.variant).toBe('dark');
    unmount();
    render(<DialMachine options={['1', '2']} variant="light" onChoose={() => {}} />);
    expect(screen.getByTestId('machine-dial').dataset.variant).toBe('light');
  });
});
