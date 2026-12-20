import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import QuestEntry from './QuestEntry';
import { dayKey } from '@/lib/game-quest';

const TODAY = dayKey();
function seed(done: number[], badges: string[] = []) {
  window.localStorage.setItem('cc:quest:v1', JSON.stringify({ days: { [TODAY]: done }, badges }));
}

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe('乐园首页 · 今日三关入口', () => {
  it('首帧不显示进度点，挂载后读到 0 关显示起点文案', async () => {
    render(<QuestEntry />);
    const link = screen.getByTestId('quest-entry');
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('/games/quest');
    expect(link.textContent).toContain('今日三关');
    await waitFor(() => expect(link.getAttribute('data-done')).toBe('0'));
    expect(screen.getByTestId('quest-entry-progress').getAttribute('data-count')).toBe('0');
    for (let i = 0; i < 3; i++) {
      expect(screen.getByTestId('quest-entry-dot-' + i).getAttribute('data-done')).toBe('0');
    }
    expect(screen.getByTestId('quest-entry-line').textContent).toBe('三科各一关，跑完盖徽章');
  });

  it('跑过一站点亮一颗星并写今日 1/3', async () => {
    seed([0]);
    render(<QuestEntry />);
    await waitFor(() =>
      expect(screen.getByTestId('quest-entry').getAttribute('data-done')).toBe('1')
    );
    const dots = [0, 1, 2].map((i) =>
      screen.getByTestId('quest-entry-dot-' + i).getAttribute('data-done')
    );
    expect(dots).toEqual(['1', '0', '0']);
    expect(screen.getByTestId('quest-entry-line').textContent).toBe('今日 1/3 · 接着跑');
  });

  it('三关都跑完换收尾文案，不会再提示接着跑', async () => {
    seed([0, 1, 2], [TODAY]);
    render(<QuestEntry />);
    await waitFor(() =>
      expect(screen.getByTestId('quest-entry').getAttribute('data-done')).toBe('3')
    );
    expect(screen.getByTestId('quest-entry-line').textContent).toBe('今日三关跑完了 ✓');
    expect(screen.getByTestId('quest-entry-line').textContent).not.toContain('接着跑');
  });

  it('别的日子的进度不算进今天', async () => {
    window.localStorage.setItem(
      'cc:quest:v1',
      JSON.stringify({ days: { '2000-01-01': [0, 1] }, badges: [] })
    );
    render(<QuestEntry />);
    await waitFor(() =>
      expect(screen.getByTestId('quest-entry').getAttribute('data-done')).toBe('0')
    );
    expect(screen.getByTestId('quest-entry-line').textContent).toBe('三科各一关，跑完盖徽章');
  });
});
