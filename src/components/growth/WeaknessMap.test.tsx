import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

import WeaknessMap from './WeaknessMap';
import type { FocusRun } from '@/lib/game-focus-log';

const STATS = {
  'math-challenge': { best: 200, plays: 5, level: 1 },
  'word-bake': { best: 120, plays: 4, level: 3 },
};
const RECENT = {
  'math-challenge': [90, 70],
  'word-bake': [118, 120, 119],
};

afterEach(() => cleanup());

describe('成长册 × 薄弱画像', () => {
  it('一个都没玩过时，热力图全是「没开过」并给一句鼓励', () => {
    render(<WeaknessMap stats={{}} recent={{}} />);
    expect(screen.getByTestId('weakness-map')).toBeTruthy();
    expect(screen.queryByTestId('weakness-top-0')).toBeNull();
    expect(screen.getByText(/随便挑一个开局吧/)).toBeTruthy();
    expect(screen.getByTestId('weakness-tile-math-challenge').getAttribute('data-band')).toBe(
      'untried'
    );
  });

  it('低档位又打不出最好成绩的游戏排在最该补的第一位', () => {
    render(<WeaknessMap stats={STATS} recent={RECENT} />);
    const first = screen.getByTestId('weakness-top-0');
    expect(first.textContent).toContain('计算挑战');
    expect(first.textContent).toContain('回第 1 档');
    expect(screen.getByTestId('weakness-tile-math-challenge').getAttribute('data-band')).toBe(
      'veryWeak'
    );
    expect(screen.getByTestId('weakness-tile-word-bake').getAttribute('data-band')).toBe('strong');
  });

  it('按学科筛选后只留那一科的行', () => {
    render(<WeaknessMap stats={STATS} recent={RECENT} subject="英语" />);
    expect(screen.getByTestId('weakness-row-英语')).toBeTruthy();
    expect(screen.queryByTestId('weakness-row-数学')).toBeNull();
    expect(screen.getByTestId('weakness-top-0').textContent).toContain('单词烘焙房');
  });

  it('最近一局常错的题型挂在最该补的那一条上', () => {
    render(<WeaknessMap stats={STATS} recent={RECENT} weakTags={{ 'math-challenge': '凑 10' }} />);
    expect(screen.getByTestId('weakness-tag-0').textContent).toContain('常错：凑 10');
    expect(screen.getByTestId('weakness-tile-math-challenge').getAttribute('title')).toContain(
      '凑 10'
    );
  });
});

describe('成长册 × 薄弱卡里的小折线', () => {
  it('常错题型练过几次的，就在那条下面画出来', () => {
    const runs: FocusRun[] = [
      { gameId: 'math-challenge', tag: '凑 10', correct: 2, total: 8, at: 1000 },
      { gameId: 'math-challenge', tag: '凑 10', correct: 5, total: 8, at: 2000 },
    ];
    render(
      <WeaknessMap
        stats={STATS}
        recent={RECENT}
        weakTags={{ 'math-challenge': '凑 10' }}
        focusRuns={{ 'math-challenge': runs }}
      />
    );
    const first = screen.getByTestId('weakness-top-0');
    expect(first.querySelector('[data-testid="focus-trend"]')).toBeTruthy();
    expect(first.textContent).toContain('这一类最近 2 次的正确率');
    expect(screen.getAllByTestId('focus-trend')).toHaveLength(1);
  });

  it('没练过就没有折线', () => {
    render(<WeaknessMap stats={STATS} recent={RECENT} weakTags={{ 'math-challenge': '凑 10' }} />);
    expect(screen.queryByTestId('focus-trend')).toBeNull();
  });
});
