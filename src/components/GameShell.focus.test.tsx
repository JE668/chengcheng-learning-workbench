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
import { focusRunCount, lastFocusRun, recordFocusRun } from '@/lib/game-focus-log';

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
    // 顶栏徽标也含「只练「第 3 声」」，所以要连着后半句一起匹配
    const want = '练习局 · 只练「' + TAG + '」，这一局没答完';
    await waitFor(() => expect(screen.getByText((t) => t.includes(want))).toBeTruthy());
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

// 练习局成绩留痕：顶栏报上次成绩，结算说这次比上次多几题，并把这一次记下来。
describe('GameShell × 练习局成绩留痕', () => {
  it('顶栏报上一次的成绩，结算说这次多几题', async () => {
    saveRecap('tone-detective', {
      total: 8,
      correct: 5,
      avgMs: 2000,
      lines: ['这一档有点难，回上一档多练两局再来。'],
      slowest: null,
      breakAt: null,
      weakTag: TAG,
    });
    recordFocusRun('tone-detective', TAG, 2, 8, Date.now() - 86400000);
    renderShell();
    await waitFor(() => expect(screen.getByTestId('ga-practice-last')).toBeTruthy());
    expect(screen.getByTestId('ga-practice-last').textContent).toContain('上次 2/8');
    // 📈 开始屏就有折线：只练过一次 → 一个点、没有线
    expect(screen.getByTestId('focus-trend').getAttribute('data-count')).toBe('1');
    expect(screen.getByTestId('focus-trend').getAttribute('data-last')).toBe('25');
    expect(screen.queryByTestId('focus-trend-line')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    const want = '比上次 2/8 多 3 题';
    await waitFor(() => expect(screen.getByText((t) => t.includes(want))).toBeTruthy());
    expect(lastFocusRun('tone-detective', TAG)?.correct).toBe(5);
    expect(focusRunCount('tone-detective', TAG)).toBe(2);
    // 结算页折线把这一次接上了：2/8 → 5/8，第二个点 63%
    await waitFor(() =>
      expect(screen.getByTestId('focus-trend').getAttribute('data-count')).toBe('2')
    );
    expect(screen.getByTestId('focus-trend').getAttribute('data-last')).toBe('63');
    expect(screen.getByTestId('focus-trend-line')).toBeTruthy();
    expect(screen.getByTestId('focus-trend-dot-0').getAttribute('data-pct')).toBe('25');
    expect(screen.getByTestId('focus-trend-dot-1').getAttribute('data-pct')).toBe('63');
  });
});
