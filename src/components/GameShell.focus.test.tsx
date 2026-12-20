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
  getGameLevel: vi.fn(() => 2),
  setGameLevel: vi.fn(),
  getGameBest: vi.fn(() => 0),
  getGameStats: vi.fn(() => ({ best: 0, plays: 0, level: 1, avg: 0 })),
  recordGameResult: vi.fn(() => 2),
}));

import GameShell from '@/components/GameShell';
import { recordGameResult } from '@/lib/game-difficulty';
import { saveRecap } from '@/lib/game-recap';

// 🎯 练习局：URL 带 ?focus=<题型> 进来，只练这一类 —— 不领服务端种子、不记难度、不发积分。
const LEVELS = [{ name: '入门', tag: '声调' }];
const TAG = '第 3 声';

function renderShell() {
  return render(
    <GameShell gameId="tone-detective" title="声调烤炉" mokoKey="lemei" levels={LEVELS}>
      {({ onFinish }) => <button onClick={() => onFinish(80)}>交卷</button>}
    </GameShell>
  );
}

/** 只数「领种子 / 交卷」这两条接口的调用次数（统计层自己的请求不算）。 */
function runCalls(): number {
  return vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes('/api/games/run')).length;
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/games/tone-detective?focus=' + encodeURIComponent(TAG));
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({}) }))
  );
  vi.mocked(recordGameResult).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

describe('GameShell × 只练这一类', () => {
  it('顶栏标明这是练习局，开局不去领服务端种子', async () => {
    renderShell();
    await waitFor(() => expect(screen.getByTestId('ga-practice')).toBeTruthy());
    expect(screen.getByTestId('ga-practice').textContent).toContain('只练「' + TAG + '」');
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    expect(runCalls()).toBe(0);
  });

  it('结算只说练习局，不计分也不动难度档位', async () => {
    renderShell();
    await waitFor(() => expect(screen.getByTestId('ga-practice')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    const want = '练习局 · 只练「' + TAG + '」，不计分';
    await waitFor(() => expect(screen.getByText((t) => t.includes(want))).toBeTruthy());
    expect(vi.mocked(recordGameResult)).not.toHaveBeenCalled();
    expect(runCalls()).toBe(0);
  });

  it('复盘里点名了常错题型，就给「只练这一类」的入口', async () => {
    saveRecap('tone-detective', {
      total: 8,
      correct: 6,
      avgMs: 2100,
      lines: ['「第 3 声」错了 2 次，下局先把这一类过一遍。'],
      slowest: null,
      breakAt: null,
      weakTag: TAG,
    });
    renderShell();
    await waitFor(() => expect(screen.getByTestId('ga-practice')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    const link = await waitFor(() => screen.getByTestId('ga-recap-focus'));
    expect(link.getAttribute('href')).toBe(
      '/games/tone-detective?focus=' + encodeURIComponent(TAG)
    );
    expect(link.textContent).toContain('只练「' + TAG + '」');
  });

  it('练完这一类，结算页给一条回正式关的路，再玩一次就是再练一次', async () => {
    renderShell();
    await waitFor(() => expect(screen.getByTestId('ga-practice')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    const back = await waitFor(() => screen.getByTestId('ga-practice-back'));
    expect(back.getAttribute('href')).toBe('/games/tone-detective');
    expect(back.textContent).toContain('回正式关');
    expect(screen.getByText('🔁 再练一次')).toBeTruthy();
  });
});
