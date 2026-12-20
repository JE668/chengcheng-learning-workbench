import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import TodayPick from './TodayPick';
import { recordTagMisses } from '@/lib/game-tags-log';
import type { CatalogGame } from '@/lib/game-catalog';

const LIST: CatalogGame[] = [
  {
    id: 'tone-detective',
    title: '声调烤炉',
    subject: '语文',
    difficulty: '3 档',
    desc: '听声调',
    img: '/moko/lemei.webp',
  },
  {
    id: 'math-challenge',
    title: '计算挑战',
    subject: '数学',
    difficulty: '3 档',
    desc: '算加减',
    img: '/moko/lemei.webp',
  },
  {
    id: 'schulte',
    title: '舒尔特方格',
    subject: '专注',
    difficulty: '3 档',
    desc: '按顺序点数字',
    img: '/moko/lemei.webp',
  },
];

const miss = (tag: string) => ({ q: 1, ok: false, ms: 800, streak: 0, tag });

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe('乐园首页 · 今天先练这个', () => {
  it('这周没有错题流水时不渲染', () => {
    const { container } = render(<TodayPick games={LIST} />);
    expect(container.innerHTML).toBe('');
  });

  it('挑错得最多的一类，直达那一关的练习局', () => {
    const now = Date.now();
    recordTagMisses('tone-detective', [miss('第 3 声'), miss('第 3 声'), miss('第 1 声')], now);
    recordTagMisses('math-challenge', [miss('凑 10')], now);
    render(<TodayPick games={LIST} />);
    const box = screen.getByTestId('today-pick');
    expect(box.getAttribute('data-game')).toBe('tone-detective');
    expect(box.getAttribute('data-tag')).toBe('第 3 声');
    expect(box.textContent).toContain('声调烤炉 · 第 3 声');
    expect(box.textContent).toContain('这周错了 2 次');
    const go = screen.getByTestId('today-pick-go');
    expect(go.getAttribute('href')).toBe(
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
    expect(go.textContent).toContain('去练这一类');
  });

  it('故事答题去故事题练习页，标题用中文名', () => {
    recordTagMisses('story-capture', [miss('表内乘法'), miss('表内乘法'), miss('表内乘法')]);
    render(<TodayPick games={LIST} />);
    expect(screen.getByTestId('today-pick').textContent).toContain('捕捉萌可 · 表内乘法');
    expect(screen.getByTestId('today-pick-go').getAttribute('href')).toBe(
      '/story/practice?tag=' + encodeURIComponent('表内乘法')
    );
  });

  it('不能按题型重排的游戏退回那一关本身', () => {
    recordTagMisses('schulte', [miss('专注')]);
    render(<TodayPick games={LIST} />);
    const go = screen.getByTestId('today-pick-go');
    expect(go.getAttribute('href')).toBe('/games/schulte');
    expect(go.textContent).toContain('去玩');
    expect(go.textContent).not.toContain('去练这一类');
  });
});
