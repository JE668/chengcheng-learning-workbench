import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import GamesPage from './page';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 img 标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe('乐园首页 · 专区入口宫格', () => {
  it('七个专区入口收进一个两列宫格，各自指向对应专页', () => {
    render(<GamesPage />);
    const grid = screen.getByTestId('games-entries');
    expect(grid.className).toContain('grid-cols-2');
    expect(grid.children.length).toBe(7);
    const want: [string, string][] = [
      ['quest-entry', '/games/quest'],
      ['growth-entry', '/growth'],
      ['adventure-entry', '/games/adventure'],
      ['story-entry', '/story'],
      ['pinyin-entry', '/pinyin-quest'],
      ['final-review-entry', '/final-review'],
      ['xiangqi-entry', '/xiangqi'],
    ];
    for (const [id, href] of want) {
      const a = screen.getByTestId(id);
      expect(a.tagName).toBe('A');
      expect(a.getAttribute('href')).toBe(href);
      expect(grid.contains(a)).toBe(true);
    }
    // 入口还在目录前面：孩子先看到专区，再往下是搜索筛选
    const catalog = screen.getByTestId('games-catalog');
    expect(grid.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('首页仍挂着 46 个小游戏与那张大字招牌铺', () => {
    render(<GamesPage />);
    expect(document.querySelectorAll('[data-testid^="games-card-"]').length).toBe(46);
    expect(screen.getByText('识字招牌铺')).toBeTruthy();
    expect(screen.getByTestId('games-count').textContent).toBe('共 46 个游戏');
  });
});
