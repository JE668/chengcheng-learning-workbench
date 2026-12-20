import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen, waitFor } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (p: Record<string, unknown>) => React.createElement('img', p),
}));
vi.mock('@/lib/sfx', () => ({
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxStar: vi.fn(),
}));
vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(() => Promise.resolve()),
  prefetchTtsBatch: vi.fn(),
}));
vi.mock('@/lib/game-difficulty', () => ({
  getGameLevel: vi.fn(() => 1),
  setGameLevel: vi.fn(),
  getGameBest: vi.fn(() => 0),
  getGameStats: vi.fn(() => ({ best: 0, plays: 0, level: 1, avg: 0 })),
  recordGameResult: vi.fn(() => 1),
}));

import GameShell from '@/components/GameShell';
import { invalidateGameStatsCache } from '@/lib/game-stats-client';
import { loadQuestDone } from '@/lib/game-quest';

const LEVELS = [{ name: '入门', tag: '10 以内' }];
const DAY = '2026-12-20';

function renderShell(quest?: { day: string; index: number } | null) {
  return render(
    <GameShell
      gameId="math-challenge"
      title="计算挑战"
      mokoKey="courageping"
      levels={LEVELS}
      quest={quest}
    >
      {({ onFinish }) => <button onClick={() => onFinish(120)}>交卷</button>}
    </GameShell>
  );
}

async function playOnce() {
  await waitFor(() => expect(screen.getByRole('button', { name: /开始游戏/ })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
  await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
  fireEvent.click(screen.getByText('交卷'));
  await waitFor(() => expect(screen.getByTestId('moko-bond-result')).toBeTruthy());
}

beforeEach(() => {
  localStorage.clear();
  invalidateGameStatsCache();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/api/games/run')
        ? { ok: true, json: async () => ({ runId: 'run-1', seed: 42 }) }
        : { ok: true, json: async () => ({ message: '获得 120 积分！' }) }
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GameShell × 今日三关', () => {
  it('从路线进来时，结算会记下这一站，并给一个回路线页的按钮', async () => {
    renderShell({ day: DAY, index: 1 });
    await playOnce();
    expect(loadQuestDone(DAY)).toEqual([1]);
    const back = screen.getByTestId('quest-back');
    expect(back.getAttribute('href')).toBe('/games/quest?day=' + DAY);
  });

  it('自己进来玩的局不记路线，也没有回路线按钮', async () => {
    renderShell();
    await playOnce();
    expect(loadQuestDone(DAY)).toEqual([]);
    expect(screen.queryByTestId('quest-back')).toBeNull();
  });
});
