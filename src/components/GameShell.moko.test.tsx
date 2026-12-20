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
import { getMokoBond } from '@/lib/moko-bond';
import { invalidateGameStatsCache } from '@/lib/game-stats-client';

const LEVELS = [{ name: '入门', tag: '10 以内' }];

function renderShell() {
  return render(
    <GameShell gameId="math-challenge" title="计算挑战" mokoKey="courageping" levels={LEVELS}>
      {({ onFinish }) => <button onClick={() => onFinish(120)}>交卷</button>}
    </GameShell>
  );
}

beforeEach(() => {
  localStorage.clear();
  invalidateGameStatsCache();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ message: '获得 120 积分！' }) }))
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GameShell × 萌可同行', () => {
  it('本机没有纪录、服务端有更高分时，结算页显示台账里的最高分', async () => {
    // 换设备场景：本机 localStorage 空白，服务端记得这孩子最高 300 分。
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/games/stats')
          ? {
              ok: true,
              json: async () => ({
                stats: { 'math-challenge': { best: 300, plays: 9, level: 3 } },
              }),
            }
          : { ok: true, json: async () => ({ message: '获得 120 积分！' }) }
      )
    );
    renderShell();
    await waitFor(() => expect(screen.getByRole('button', { name: /开始游戏/ })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    await waitFor(() => expect(screen.getByTestId('moko-bond-result')).toBeTruthy());
    expect(screen.getByText(/历史最高分：300 分/)).toBeTruthy();
  });

  it('开局前展示萌可委托剧情与默契等级', () => {
    renderShell();
    expect(screen.getByText(/萌可委托/)).toBeTruthy();
    expect(screen.getByText(/正正萌可的星光列车要出发了/)).toBeTruthy();
    expect(screen.getByText(/和正正萌可的默契 Lv\.1 · 初识伙伴/)).toBeTruthy();
  });

  it('进入游戏后萌可教练常驻，结算时结算默契并升级', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    // 开局要先向服务端领种子（POST /api/games/run）——游戏屏在响应回来之后才挂载。
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());

    fireEvent.click(screen.getByText('交卷'));
    await waitFor(() => expect(screen.getByTestId('moko-bond-result')).toBeTruthy());
    const result = screen.getByTestId('moko-bond-result').textContent || '';
    expect(result).toContain('Lv.2 · 默契搭档');
    expect(result).toContain('+130');
    expect(result).toContain('默契升级');
    expect(getMokoBond('courageping').xp).toBe(130);

    fireEvent.click(screen.getByText(/再玩一次/));
    await waitFor(() => expect(screen.queryByTestId('moko-bond-result')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
  });
  it('换设备后默契等级从台账补回来（本机 0、台账 600 → Lv.4）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/games/stats')
          ? {
              ok: true,
              json: async () => ({ bond: { courageping: { xp: 600, plays: 6 } } }),
            }
          : { ok: true, json: async () => ({ message: '获得 120 积分！' }) }
      )
    );
    renderShell();
    await waitFor(() => expect(screen.getByText(/默契 Lv\.4 · 魔法挚友/)).toBeTruthy());
    expect(getMokoBond('courageping').xp).toBe(600);
  });

  it('换设备后结算页的最近五次成绩来自台账', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/games/stats')
          ? {
              ok: true,
              json: async () => ({ recent: { 'math-challenge': [10, 20, 30] } }),
            }
          : { ok: true, json: async () => ({ message: '获得 120 积分！' }) }
      )
    );
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    await waitFor(() => expect(screen.getByText(/最近五次/)).toBeTruthy());
    for (const s of ['10', '20', '30']) {
      expect(screen.getAllByText(s).length).toBeGreaterThan(0);
    }
    // 复盘条：本次 120 比上一次 30 高 90 分
    const trend = screen.getByTestId('score-trend');
    expect(trend.getAttribute('data-delta')).toBe('90');
    expect(trend.getAttribute('data-best')).toBe('120');
    expect(trend.textContent).toContain('比上次 +90');
  });

  it('结算页展示上一局的复盘（慢题 / 连击 / 薄弱题型）', async () => {
    // useGaRun.finish 在调 onFinish 之前就把复盘落了盘，这里直接摆一份进去，
    // 验证 GameShell 会把它读出来并渲染成面板。
    localStorage.setItem(
      'cc:gaRecap:v1:math-challenge',
      JSON.stringify({
        total: 8,
        correct: 6,
        avgMs: 3000,
        lines: ['对了 6/8，平均每题 3.0 秒。', '第 7 题卡了 9.0 秒，先跳过它、回头再想会更快。'],
        slowest: { q: 7, ms: 9000 },
        breakAt: null,
        weakTag: null,
      })
    );
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    fireEvent.click(screen.getByText('交卷'));
    await waitFor(() => expect(screen.getByTestId('ga-recap')).toBeTruthy());
    const box = screen.getByTestId('ga-recap');
    expect(box.getAttribute('data-lines')).toBe('2');
    expect(box.textContent).toContain('第 7 题卡了 9.0 秒');
  });
});
