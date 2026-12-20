import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import GamesCatalog from './GamesCatalog';
import { RUN_LOG_KEY } from '@/lib/game-weekly';
import type { CatalogGame } from '@/lib/game-catalog';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 img 标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));

const LIST: CatalogGame[] = [
  {
    id: 'math-challenge',
    title: '计算挑战',
    subject: '数学',
    difficulty: '3 档',
    desc: '按电池算加减',
    img: '/moko/lemei.webp',
  },
  {
    id: 'sudoku-isle',
    title: '数独小岛',
    subject: '数学',
    difficulty: '3 档',
    desc: '填宫格',
    img: '/moko/lemei.webp',
  },
  {
    id: 'tone-detective',
    title: '声调烤炉',
    subject: '语文',
    difficulty: '3 档',
    desc: '听一听选声调',
    img: '/moko/lemei.webp',
  },
  {
    id: 'word-bake',
    title: '单词烘焙房',
    subject: '英语',
    difficulty: '3 档',
    desc: '拼字母做蛋糕',
    img: '/moko/lemei.webp',
  },
  {
    id: 'light-circuit',
    title: '电路小工坊',
    subject: '科学',
    difficulty: '3 档',
    desc: '接通小灯泡',
    img: '/moko/lemei.webp',
  },
];

const cards = () => Array.from(document.querySelectorAll('[data-testid^="games-card-"]'));
const input = () => screen.getByTestId('games-search') as HTMLInputElement;

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
});

describe('乐园目录 · 筛选与搜索', () => {
  it('首帧平铺全部小游戏，带学科徽标，没有最近记录时不占位', () => {
    render(<GamesCatalog games={LIST} />);
    expect(screen.getByTestId('games-count').textContent).toBe('共 5 个游戏');
    expect(cards().length).toBe(5);
    expect(screen.queryByTestId('games-recent')).toBeNull();
    expect(screen.queryByTestId('games-empty')).toBeNull();
    expect(screen.getByTestId('games-chip-全部').getAttribute('data-active')).toBe('1');
    expect(screen.queryByTestId('games-reset')).toBeNull();
    expect(screen.getByTestId('games-chip-数学').textContent).toContain('2');
    expect(screen.getByTestId('games-card-sudoku-isle').getAttribute('data-subject')).toBe('数学');
    // 科学只有 1 个，专注 0 个：不显示空学科按钮
    expect(screen.getByTestId('games-chip-科学')).toBeTruthy();
    expect(screen.queryByTestId('games-chip-专注')).toBeNull();
  });

  it('点学科按钮只留这一科，计数跟着变', () => {
    render(<GamesCatalog games={LIST} />);
    fireEvent.click(screen.getByTestId('games-chip-数学'));
    expect(cards().length).toBe(2);
    for (const c of cards()) expect(c.getAttribute('data-subject')).toBe('数学');
    expect(screen.getByTestId('games-count').textContent).toBe('找到 2 个游戏');
    expect(screen.getByTestId('games-chip-数学').getAttribute('data-active')).toBe('1');
    expect(screen.getByTestId('games-chip-全部').getAttribute('data-active')).toBe('0');
    // 筛选条里也有一枚清除按钮，不用滑到页面最底下的空态
    expect(screen.getByTestId('games-reset')).toBeTruthy();
  });

  it('搜索关键词、清空搜索、组合落空给空态并能一键清除筛选', () => {
    render(<GamesCatalog games={LIST} />);
    fireEvent.change(input(), { target: { value: '数独' } });
    expect(cards().length).toBe(1);
    expect(screen.getByTestId('games-card-sudoku-isle')).toBeTruthy();
    expect(screen.getByTestId('games-count').textContent).toBe('找到 1 个游戏');
    fireEvent.click(screen.getByTestId('games-search-clear'));
    expect(input().value).toBe('');
    expect(cards().length).toBe(5);
    expect(screen.queryByTestId('games-search-clear')).toBeNull();
    expect(screen.queryByTestId('games-reset')).toBeNull();

    fireEvent.click(screen.getByTestId('games-chip-语文'));
    fireEvent.change(input(), { target: { value: 'zzzz' } });
    expect(cards().length).toBe(0);
    expect(screen.getByTestId('games-empty').textContent).toContain('没找到匹配的游戏');
    expect(screen.getByTestId('games-count').textContent).toBe('找到 0 个游戏');

    fireEvent.click(screen.getByTestId('games-clear'));
    expect(cards().length).toBe(5);
    expect(input().value).toBe('');
    expect(screen.getByTestId('games-chip-全部').getAttribute('data-active')).toBe('1');
    expect(screen.queryByTestId('games-empty')).toBeNull();
    expect(screen.queryByTestId('games-reset')).toBeNull();
  });

  it('筛选条里的清除按钮：只按过学科也能一键回到全部', () => {
    render(<GamesCatalog games={LIST} />);
    fireEvent.click(screen.getByTestId('games-chip-英语'));
    expect(cards().length).toBe(1);
    fireEvent.click(screen.getByTestId('games-reset'));
    expect(cards().length).toBe(5);
    expect(screen.getByTestId('games-chip-全部').getAttribute('data-active')).toBe('1');
    expect(screen.queryByTestId('games-reset')).toBeNull();
  });
});

describe('乐园目录 · 接着玩', () => {
  it('从闯关流水倒着排出最近玩过的，同一游戏只留最新一条', () => {
    window.localStorage.setItem(
      RUN_LOG_KEY,
      JSON.stringify([
        { gameId: 'math-challenge', correct: 2, total: 5, score: 40, at: 1000 },
        { gameId: 'story-capture', correct: 1, total: 1, score: 10, at: 1100 },
        { gameId: 'tone-detective', correct: 4, total: 5, score: 60, at: 1200 },
        { gameId: 'math-challenge', correct: 5, total: 5, score: 88, at: 1300 },
      ])
    );
    render(<GamesCatalog games={LIST} />);
    const box = screen.getByTestId('games-recent');
    expect(box.textContent).toContain('接着玩');
    const items = within(box).getAllByRole('link');
    expect(items.map((a) => a.getAttribute('data-testid'))).toEqual([
      'games-recent-math-challenge',
      'games-recent-tone-detective',
    ]);
    expect(items[0].getAttribute('href')).toBe('/games/math-challenge');
    expect(items[0].textContent).toContain('上次 88 分');
    expect(items[0].textContent).toContain('对 5/5');
    expect(items[1].textContent).toContain('上次 60 分');
    // 平铺卡片仍然都在
    expect(cards().length).toBe(5);
  });

  it('筛选或搜索时收起接着玩，回到全部又回来', () => {
    window.localStorage.setItem(
      RUN_LOG_KEY,
      JSON.stringify([{ gameId: 'math-challenge', correct: 5, total: 5, score: 88, at: 1300 }])
    );
    render(<GamesCatalog games={LIST} />);
    expect(screen.getByTestId('games-recent')).toBeTruthy();
    fireEvent.click(screen.getByTestId('games-chip-数学'));
    expect(screen.queryByTestId('games-recent')).toBeNull();
    fireEvent.click(screen.getByTestId('games-chip-全部'));
    expect(screen.getByTestId('games-recent')).toBeTruthy();
    fireEvent.change(input(), { target: { value: '数独' } });
    expect(screen.queryByTestId('games-recent')).toBeNull();
  });
});

describe('乐园目录 · 接着玩的小柱条与没玩过', () => {
  it('接着玩卡片带最近五次柱条，没有记录的游戏不画', () => {
    window.localStorage.setItem(
      RUN_LOG_KEY,
      JSON.stringify([
        { gameId: 'math-challenge', correct: 5, total: 5, score: 88, at: 1300 },
        { gameId: 'tone-detective', correct: 4, total: 5, score: 60, at: 1200 },
      ])
    );
    window.localStorage.setItem('cc:gaRecent:v1:math-challenge', JSON.stringify([40, 60, 88]));
    render(<GamesCatalog games={LIST} />);
    const mathCard = screen.getByTestId('games-recent-math-challenge');
    const spark = within(mathCard).getByTestId('recent-spark');
    expect(spark.getAttribute('data-count')).toBe('3');
    expect(within(mathCard).getByTestId('recent-spark-bar-2').getAttribute('data-score')).toBe(
      '88'
    );
    expect(
      within(screen.getByTestId('games-recent-tone-detective')).queryByTestId('recent-spark')
    ).toBeNull();
  });

  it('没玩过：闯关流水与难度档位都算玩过，叠加学科、全部玩过给提示，清除筛选能还原', () => {
    window.localStorage.setItem(
      RUN_LOG_KEY,
      JSON.stringify([
        { gameId: 'math-challenge', correct: 2, total: 5, score: 40, at: 1000 },
        { gameId: 'tone-detective', correct: 4, total: 5, score: 60, at: 1200 },
      ])
    );
    // sudoku-isle 没进流水，但难度档位记了 2 局：同样算玩过
    window.localStorage.setItem(
      'cc:gameDiff:v1:sudoku-isle',
      JSON.stringify({ level: 1, avg: 60, plays: 2 })
    );
    render(<GamesCatalog games={LIST} />);
    const toggle = screen.getByTestId('games-unplayed');
    expect(toggle.textContent).toContain('没玩过');
    expect(toggle.textContent).toContain('2');
    expect(toggle.getAttribute('data-active')).toBe('0');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('data-active')).toBe('1');
    expect(cards().map((c) => c.getAttribute('data-testid'))).toEqual([
      'games-card-word-bake',
      'games-card-light-circuit',
    ]);
    // 数学 3 个全玩过：空态换成「这一边都玩过了」
    fireEvent.click(screen.getByTestId('games-chip-数学'));
    expect(cards().length).toBe(0);
    expect(screen.getByTestId('games-empty').textContent).toContain('这一边都玩过了');
    expect(screen.getByTestId('games-empty').textContent).not.toContain('没找到匹配的游戏');
    // 清除筛选把没玩过开关也一起关掉
    fireEvent.click(screen.getByTestId('games-reset'));
    expect(cards().length).toBe(5);
    expect(screen.getByTestId('games-unplayed').getAttribute('data-active')).toBe('0');
    expect(screen.getByTestId('games-chip-全部').getAttribute('data-active')).toBe('1');
    fireEvent.click(screen.getByTestId('games-unplayed'));
    expect(cards().length).toBe(2);
    fireEvent.click(screen.getByTestId('games-unplayed'));
    expect(cards().length).toBe(5);
  });
});
