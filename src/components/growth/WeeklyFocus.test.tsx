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
});
