import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

import WeeklyFocus from './WeeklyFocus';
import { clearTagMisses, recordTagMisses } from '@/lib/game-tags-log';

function ans(ok: boolean, tag?: string) {
  return { q: 1, ok, ms: 900, streak: 0, tag };
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  clearTagMisses();
});

describe('成长册 · 这周最该练的三类', () => {
  it('没有流水时给一句引导，不列空行', () => {
    render(<WeeklyFocus titleOf={(id) => (id === 'tone-detective' ? '声调烤炉' : id)} />);
    expect(screen.getByTestId('weekly-focus').getAttribute('data-count')).toBe('0');
    expect(screen.getByTestId('weekly-focus-empty').textContent).toContain('多玩几局');
  });

  it('列出错得最多的类，能直接去练这一类', () => {
    const now = Date.now();
    recordTagMisses('tone-detective', [ans(false, '第 3 声'), ans(false, '第 3 声')], now);
    recordTagMisses('pinyin-spell', [ans(false, '第 2 声')], now);
    render(<WeeklyFocus titleOf={(id) => (id === 'tone-detective' ? '声调烤炉' : id)} />);
    const box = screen.getByTestId('weekly-focus');
    expect(box.getAttribute('data-count')).toBe('2');
    const first = screen.getByTestId('weekly-focus-0');
    expect(first.getAttribute('data-game')).toBe('tone-detective');
    expect(first.getAttribute('data-tag')).toBe('第 3 声');
    expect(first.getAttribute('data-wrong')).toBe('2');
    expect(first.textContent).toContain('声调烤炉 · 第 3 声');
    expect(first.textContent).toContain('错了 2 次');
    expect(screen.getByTestId('weekly-focus-go-0').getAttribute('href')).toBe(
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
    // 还接不上练习局的游戏，退回普通关卡页
    expect(screen.getByTestId('weekly-focus-go-1').getAttribute('href')).toBe(
      '/games/pinyin-spell'
    );
  });

  it('顺带报一句这周摸过几个游戏，还没碰的给三条直达', () => {
    const now = Date.now();
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], now);
    render(
      <WeeklyFocus
        titleOf={(id) => ({ 'tone-detective': '声调烤炉', 'word-bake': '单词烘焙房' })[id] ?? id}
        allGameIds={['tone-detective', 'word-bake', 'soduku-isle']}
      />
    );
    const cov = screen.getByTestId('weekly-focus-coverage');
    expect(cov.getAttribute('data-games')).toBe('1');
    expect(cov.getAttribute('data-tags')).toBe('1');
    expect(cov.getAttribute('data-untouched')).toBe('2');
    expect(cov.textContent).toContain('这周摸过');
    expect(cov.textContent).toContain('没碰过');
    expect(screen.getByTestId('weekly-focus-open-0').getAttribute('href')).toBe('/games/word-bake');
    expect(screen.getByTestId('weekly-focus-open-0').textContent).toContain('单词烘焙房');
  });

  it('没给游戏清单时不多说这一句', () => {
    render(<WeeklyFocus titleOf={(id) => id} />);
    expect(screen.queryByTestId('weekly-focus-coverage')).toBeNull();
  });
});

// 偏科提示：按学科数一数这周碰过几个，偏了就点名。
const SUBJ: Record<string, string> = {
  'math-challenge': '数学',
  'number-hop': '数学',
  'tone-detective': '语文',
  'word-bake': '英语',
};
const subjOf = (id: string) => SUBJ[id];

describe('成长册 · 偏科提示', () => {
  it('有整科没碰过就点名', () => {
    recordTagMisses('math-challenge', [ans(false, '凑 10')], Date.now());
    render(
      <WeeklyFocus
        titleOf={(id) => id}
        subjectOf={subjOf}
        weakest={{ 语文: { gameId: 'tone-detective', title: '声调烤炉' } }}
        allGameIds={['math-challenge', 'number-hop', 'tone-detective', 'word-bake']}
      />
    );
    expect(screen.getByTestId('weekly-focus-subject-0').getAttribute('data-subject')).toBe('语文');
    expect(screen.getByTestId('weekly-focus-subject-0').getAttribute('data-touched')).toBe('0');
    expect(screen.getByTestId('weekly-focus-subject-1').getAttribute('data-touched')).toBe('1');
    expect(screen.getByTestId('weekly-focus-subject-1').getAttribute('data-total')).toBe('2');
    const skew = screen.getByTestId('weekly-focus-skew');
    expect(skew.getAttribute('data-subject')).toBe('语文');
    expect(skew.textContent).toContain('语文 这周一个都没碰');
    // 偏科提示本身就是一条路：直接去该科最该补的那一关
    expect(skew.getAttribute('href')).toBe('/games/tone-detective');
    expect(skew.getAttribute('data-game')).toBe('tone-detective');
    expect(screen.getByTestId('weekly-focus-skew-go').textContent).toContain('先补《声调烤炉》');
  });

  it('练得还算均衡就不啰嗦', () => {
    recordTagMisses('math-challenge', [ans(false, '凑 10')], Date.now());
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], Date.now());
    render(
      <WeeklyFocus
        titleOf={(id) => id}
        subjectOf={subjOf}
        allGameIds={['math-challenge', 'number-hop', 'tone-detective']}
      />
    );
    expect(screen.getByTestId('weekly-focus-subjects')).toBeTruthy();
    expect(screen.getByTestId('weekly-focus-subject-1')).toBeTruthy();
    expect(screen.queryByTestId('weekly-focus-subject-2')).toBeNull();
    expect(screen.queryByTestId('weekly-focus-skew')).toBeNull();
  });

  it('一科练得比另一科多一倍，提醒换一科', () => {
    const now = Date.now();
    recordTagMisses('math-challenge', [ans(false, '凑 10'), ans(false, '凑 20')], now);
    recordTagMisses('number-hop', [ans(false, '十以内')], now);
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], now);
    render(
      <WeeklyFocus
        titleOf={(id) => id}
        subjectOf={subjOf}
        allGameIds={['math-challenge', 'number-hop', 'tone-detective']}
      />
    );
    const skew = screen.getByTestId('weekly-focus-skew');
    expect(skew.getAttribute('data-subject')).toBe('语文');
    expect(skew.textContent).toContain('有点偏');
    // 没给 weakest 时退回游戏列表，不给出一个假的空链接
    expect(skew.getAttribute('href')).toBe('/games');
    expect(screen.getByTestId('weekly-focus-skew-go').textContent).toContain('去挑一关');
  });
});

// 故事答题（捕捉萌可）也落错题流水：行里给中文名与 /story 直达，但不冒充 /games 里的游戏。
describe('成长册 · 故事答题的错题回流', () => {
  it('story-capture 显示「捕捉萌可」，直达 /story，不计入 /games 覆盖数', () => {
    const now = Date.now();
    recordTagMisses(
      'story-capture',
      [ans(false, '偏旁'), ans(false, '偏旁'), ans(false, '偏旁')],
      now
    );
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], now);
    render(
      <WeeklyFocus
        titleOf={(id) => (id === 'tone-detective' ? '声调烤炉' : undefined)}
        allGameIds={['tone-detective', 'word-bake']}
      />
    );
    const first = screen.getByTestId('weekly-focus-0');
    expect(first.getAttribute('data-game')).toBe('story-capture');
    expect(first.getAttribute('data-tag')).toBe('偏旁');
    expect(first.textContent).toContain('捕捉萌可 · 偏旁');
    expect(screen.getByTestId('weekly-focus-go-0').getAttribute('href')).toBe(
      '/story/practice?tag=' + encodeURIComponent('偏旁')
    );
    // second row still works for a real game
    expect(screen.getByTestId('weekly-focus-go-1').getAttribute('href')).toBe(
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
    const cov = screen.getByTestId('weekly-focus-coverage');
    expect(cov.getAttribute('data-games')).toBe('1');
    expect(cov.getAttribute('data-untouched')).toBe('1');
    expect(cov.textContent).toContain('没碰过');
  });
});
