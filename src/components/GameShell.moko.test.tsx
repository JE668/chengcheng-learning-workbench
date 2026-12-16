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
  recordGameResult: vi.fn(() => 1),
}));

import GameShell from '@/components/GameShell';
import { getMokoBond } from '@/lib/moko-bond';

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
});
