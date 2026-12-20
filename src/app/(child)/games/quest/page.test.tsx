import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';

import QuestPage from './page';
import { dayKey, QUEST_STAGE_COUNT } from '@/lib/game-quest';

const TODAY = dayKey();

function seed(done: number[], badges: string[] = []) {
  window.localStorage.setItem('cc:quest:v1', JSON.stringify({ days: { [TODAY]: done }, badges }));
}

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe('今日三关页面', () => {
  it('挂载后排出三站，都是可点的链接', async () => {
    render(<QuestPage />);
    expect(await screen.findByTestId('quest-stage-0')).toBeTruthy();
    for (let i = 0; i < QUEST_STAGE_COUNT; i++) {
      const card = screen.getByTestId('quest-stage-' + i);
      expect(card.tagName).toBe('A');
      expect(card.getAttribute('data-done')).toBe('false');
      expect(card.getAttribute('href')).toContain('?quest=' + i + '&day=' + TODAY);
    }
    // 第一站默认是「下一站」
    expect(screen.getByTestId('quest-stage-0').getAttribute('data-next')).toBe('true');
    expect(screen.getByTestId('quest-day').textContent).toBe(TODAY);
  });
  it('链接带着当天的日期与站号', async () => {
    render(<QuestPage />);
    const first = await screen.findByTestId('quest-stage-0');
    const anchor = first.closest('a');
    expect(anchor).toBeTruthy();
    expect(anchor?.getAttribute('href')).toContain('?quest=0&day=' + TODAY);
  });
  it('跑过一站就显示打勾，下一站顺延', async () => {
    seed([0]);
    render(<QuestPage />);
    await screen.findByTestId('quest-stage-0');
    expect(screen.getByTestId('quest-stage-0').getAttribute('data-done')).toBe('true');
    expect(screen.getByTestId('quest-stage-1').getAttribute('data-next')).toBe('true');
    expect(screen.queryByTestId('quest-done-all')).toBeNull();
  });
  it('三站全跑完显示今天已完成', async () => {
    seed([0, 1, 2], [TODAY]);
    render(<QuestPage />);
    expect(await screen.findByTestId('quest-done-all')).toBeTruthy();
    expect(screen.getByTestId('quest-badge').textContent).toContain('1');
  });
});
