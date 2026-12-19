import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Protractor } from './Protractor';

vi.mock('@/lib/sfx', () => ({ sfxClick: vi.fn() }));

function needleX2(): string {
  return screen.getByTestId('protractor-needle').getAttribute('x2') ?? '';
}

describe('Protractor', () => {
  it('量角器有 37 条 5° 刻度，读数就是传进来的角度', () => {
    render(<Protractor angle={90} onChange={vi.fn()} />);
    expect(document.querySelectorAll('[data-testid^="protractor-tick-"]').length).toBe(37);
    expect(screen.getByTestId('protractor-readout').textContent).toBe('90°');
    expect(screen.getByTestId('protractor').getAttribute('data-angle')).toBe('90');
  });

  it('角度变了指针跟着转（90° 在正上方，0° 在右边）', () => {
    const { unmount } = render(<Protractor angle={0} onChange={vi.fn()} />);
    const right = Number(needleX2());
    unmount();
    render(<Protractor angle={90} onChange={vi.fn()} />);
    const up = Number(needleX2());
    // 0° 指向右（x 大），90° 指向正上（x 回到圆心 120 附近）
    expect(right).toBeGreaterThan(up);
    expect(Math.abs(up - 120)).toBeLessThan(2);
  });

  it('−1 / +1 各调一度，−10 / +10 各调十度', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Protractor angle={90} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('protractor-dec'));
    expect(onChange).toHaveBeenLastCalledWith(89);
    fireEvent.click(screen.getByTestId('protractor-inc'));
    expect(onChange).toHaveBeenLastCalledWith(91);
    fireEvent.click(screen.getByTestId('protractor-dec10'));
    expect(onChange).toHaveBeenLastCalledWith(80);
    fireEvent.click(screen.getByTestId('protractor-inc10'));
    expect(onChange).toHaveBeenLastCalledWith(100);
    rerender(<Protractor angle={90} onChange={onChange} />);
    expect(screen.getByTestId('protractor-readout').textContent).toBe('90°');
  });

  it('顶到 0° / 180° 时对应的按钮就停住', () => {
    const { unmount } = render(<Protractor angle={0} onChange={vi.fn()} />);
    expect((screen.getByTestId('protractor-dec') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('protractor-dec10') as HTMLButtonElement).disabled).toBe(true);
    unmount();
    render(<Protractor angle={180} onChange={vi.fn()} />);
    expect((screen.getByTestId('protractor-inc') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('protractor-inc10') as HTMLButtonElement).disabled).toBe(true);
  });

  it('禁用以后按 ± 不回调', () => {
    const onChange = vi.fn();
    render(<Protractor angle={90} disabled onChange={onChange} />);
    fireEvent.click(screen.getByTestId('protractor-inc'));
    fireEvent.click(screen.getByTestId('protractor-dec'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
