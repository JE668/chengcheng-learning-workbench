import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GrowthBook from './GrowthBook';
import { games } from '@/lib/moko';

// 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 img 标签。
// 用 createElement 而不是 <img>，免得 eslint 的 @next/next/no-img-element 报错。
vi.mock('next/image', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => React.createElement('img', props),
}));

// 数据源两条：本机 localStorage 与服务端台账，都换成固定值，只测渲染与筛选。
vi.mock('@/lib/game-stats-client', () => ({
  readLocalGameStats: () => ({
    'math-challenge': { best: 92, plays: 6, level: 3 },
  }),
  loadMergedGameStats: async () => ({
    'math-challenge': { best: 92, plays: 6, level: 3 },
    'word-match': { best: 70, plays: 2, level: 1 },
  }),
  fetchServerProgress: async () => ({
    stats: {},
    recent: {
      'math-challenge': [40, 60, 92],
      'word-match': [70, 70],
    },
    bond: {},
  }),
}));

vi.mock('@/lib/ga-engine', () => ({
  getRecentResults: (id: string) => (id === 'math-challenge' ? [40, 60] : []),
}));

function row(id: string) {
  return document.querySelector(
    '[data-testid="growth-row"][data-game-id="' + id + '"]'
  ) as HTMLElement;
}

async function ready() {
  await waitFor(() => expect(screen.queryByTestId('growth-loading')).toBeNull());
}

describe('GrowthBook', () => {
  it('先给骨架，水合后填上本机与服务端的合并成绩', async () => {
    render(<GrowthBook />);
    expect(screen.getByTestId('growth-loading')).toBeTruthy();
    await ready();
    expect(screen.getByTestId('growth-played').textContent).toContain('2');
    expect(screen.getByTestId('growth-played').textContent).toContain('/' + games.length);
    // 6 + 2 局；最高分 (92 + 70) / 2 = 81
    expect(screen.getByTestId('growth-plays').textContent).toBe('8');
    expect(screen.getByTestId('growth-avg').textContent).toBe('81');
  });

  it('每行画出最近五次：涨了的标绿，柱高与分数都在', async () => {
    render(<GrowthBook />);
    await ready();
    const math = row('math-challenge');
    expect(math.dataset.trend).toBe('up');
    expect(math.textContent).toContain('比上次高 32 分');
    expect(math.textContent).toContain('第 3 档');
    // 台账只回了三次成绩，剩下两格留空位，孩子能看出「还差两局就满五次」。
    const bars = math.querySelectorAll('[data-testid="growth-spark"] [data-filled]');
    expect(bars).toHaveLength(5);
    expect(bars[2].getAttribute('data-filled')).toBe('1');
    expect(bars[3].getAttribute('data-filled')).toBe('0');
    expect(bars[4].getAttribute('data-filled')).toBe('0');
    expect(math.textContent).toContain('92');

    const word = row('word-match');
    expect(word.dataset.trend).toBe('flat');
    expect(word.textContent).toContain('和上次一样');
  });

  it('没玩过的游戏排最后，按钮写「去玩」', async () => {
    render(<GrowthBook />);
    await ready();
    const rows = screen.getAllByTestId('growth-row');
    expect(rows[rows.length - 1].getAttribute('data-trend')).toBe('none');
    expect(row('math-challenge').textContent).toContain('再玩');
    const fresh = rows[rows.length - 1];
    expect(fresh.textContent).toContain('去玩');
    expect(fresh.textContent).toContain('还没玩过');
  });

  it('学科 chip 与「只看玩过的」一起筛，筛空给空状态', async () => {
    render(<GrowthBook />);
    await ready();
    fireEvent.click(screen.getByTestId('growth-chip-英语'));
    await waitFor(() =>
      expect(
        screen.getAllByTestId('growth-row').every((r) => r.textContent?.includes('英语'))
      ).toBe(true)
    );
    expect(row('word-match')).toBeTruthy();

    fireEvent.click(screen.getByTestId('growth-chip-all'));
    fireEvent.click(screen.getByTestId('growth-only-played'));
    await waitFor(() => expect(screen.getAllByTestId('growth-row')).toHaveLength(2));
    expect(screen.getByTestId('growth-only-played').dataset.active).toBe('1');

    fireEvent.click(screen.getByTestId('growth-chip-语文'));
    await waitFor(() => expect(screen.getByTestId('growth-empty')).toBeTruthy());
  });
});
