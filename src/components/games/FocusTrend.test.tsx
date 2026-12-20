import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import FocusTrend from './FocusTrend';
import type { FocusRun } from '@/lib/game-focus-log';

const run = (correct: number, total = 8, at = 0): FocusRun => ({
  gameId: 'tone-detective',
  tag: '第 3 声',
  correct,
  total,
  at,
});

afterEach(cleanup);

describe('FocusTrend 练习局小折线', () => {
  it('没练过不占地方', () => {
    const { container } = render(<FocusTrend runs={[]} tag="第 3 声" />);
    expect(container.firstChild).toBeNull();
  });

  it('三次成绩画成折线：点数、百分比都在，最近一次写在右上', () => {
    render(<FocusTrend runs={[run(2), run(5), run(7)]} tag="第 3 声" />);
    const box = screen.getByTestId('focus-trend');
    expect(box.getAttribute('data-count')).toBe('3');
    expect(box.getAttribute('data-last')).toBe('88');
    expect(screen.getByTestId('focus-trend-line').getAttribute('points')?.split(' ').length).toBe(
      3
    );
    expect(screen.getByTestId('focus-trend-dot-0').getAttribute('data-pct')).toBe('25');
    expect(screen.getByTestId('focus-trend-dot-1').getAttribute('data-pct')).toBe('63');
    expect(screen.getByTestId('focus-trend-dot-2').getAttribute('data-pct')).toBe('88');
    expect(box.textContent).toContain('这一类最近 3 次的正确率');
    expect(screen.getByTestId('focus-trend-last').textContent).toContain('最近一次 88%');
    expect(screen.getByTestId('focus-trend-last').textContent).toContain('+63%');
    expect(box.textContent).toContain('2/8');
    expect(box.textContent).toContain('7/8');
  });

  it('只有一次就画一个点，不画线', () => {
    render(<FocusTrend runs={[run(4)]} tag="第 3 声" />);
    expect(screen.queryByTestId('focus-trend-line')).toBeNull();
    expect(screen.getByTestId('focus-trend-dot-0').getAttribute('data-pct')).toBe('50');
    expect(screen.getByTestId('focus-trend-last').textContent).toContain('最近一次 50%');
  });

  it('退步也会如实写负号', () => {
    render(<FocusTrend runs={[run(6), run(3)]} tag="第 3 声" />);
    expect(screen.getByTestId('focus-trend-last').textContent).toContain('较最早 -37%');
  });
});
