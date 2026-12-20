import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import RecentSpark from './RecentSpark';

afterEach(() => cleanup());

describe('最近五次成绩柱条', () => {
  it('没有成绩或全是坏数字时不渲染', () => {
    const a = render(<RecentSpark scores={[]} />);
    expect(a.container.innerHTML).toBe('');
    cleanup();
    const b = render(<RecentSpark scores={[NaN, Infinity]} />);
    expect(b.container.innerHTML).toBe('');
  });

  it('有几次画几根，最后一根高亮，读屏能读出成绩序列', () => {
    render(<RecentSpark scores={[40, 60, 88]} />);
    const box = screen.getByTestId('recent-spark');
    expect(box.getAttribute('data-count')).toBe('3');
    expect(box.getAttribute('aria-label')).toContain('40 → 60 → 88');
    expect(screen.getByTestId('recent-spark-bar-0').getAttribute('data-score')).toBe('40');
    expect(screen.getByTestId('recent-spark-bar-2').getAttribute('data-score')).toBe('88');
    expect(screen.getByTestId('recent-spark-bar-2').getAttribute('data-last')).toBe('1');
    expect(screen.getByTestId('recent-spark-bar-1').getAttribute('data-last')).toBeNull();
    expect(screen.queryByTestId('recent-spark-bar-3')).toBeNull();
  });

  it('超过五次只留最近五次', () => {
    render(<RecentSpark scores={[10, 20, 30, 40, 50, 60, 70]} />);
    expect(screen.getByTestId('recent-spark').getAttribute('data-count')).toBe('5');
    expect(screen.getByTestId('recent-spark-bar-0').getAttribute('data-score')).toBe('30');
    expect(screen.getByTestId('recent-spark-bar-4').getAttribute('data-score')).toBe('70');
  });

  it('分数越高柱子越高，0 分也留一点高度', () => {
    render(<RecentSpark scores={[0, 50, 100]} />);
    const h0 = parseInt((screen.getByTestId('recent-spark-bar-0') as HTMLElement).style.height, 10);
    const h1 = parseInt((screen.getByTestId('recent-spark-bar-1') as HTMLElement).style.height, 10);
    const h2 = parseInt((screen.getByTestId('recent-spark-bar-2') as HTMLElement).style.height, 10);
    expect(h0).toBe(4);
    expect(h1).toBeGreaterThan(h0);
    expect(h2).toBeGreaterThan(h1);
  });
});
