import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import GameRecap from './GameRecap';

describe('GameRecap 结算复盘面板', () => {
  it('没有复盘时不渲染', () => {
    const { container } = render(<GameRecap recap={null} />);
    expect(container.querySelector('[data-testid="ga-recap"]')).toBeNull();
  });

  it('把每行都摆出来，并标出行数', () => {
    render(<GameRecap recap={{ lines: ['对了 6/8。', '第 7 题卡了 9.0 秒。'] }} />);
    const box = screen.getByTestId('ga-recap');
    expect(box.getAttribute('data-lines')).toBe('2');
    expect(screen.getByTestId('ga-recap-line-0').textContent).toContain('对了 6/8');
    expect(screen.getByTestId('ga-recap-line-1').textContent).toContain('第 7 题');
  });
});
