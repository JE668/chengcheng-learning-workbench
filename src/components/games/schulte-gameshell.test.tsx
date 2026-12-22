/**
 * GameShell × Schulte 集成：验证「记住的关卡」与「升档后再玩一次」都对棋盘生效。
 *
 * 背景：GameShell 的 level 挂载后才由 effect 设为「记住的关卡」，而关卡组件只在
 * started=true 时才渲染；结束时 setStarted(false) 会把组件卸载，再玩一次才重新挂载。
 * 也就是说 level 变化**不会**发生在组件已挂载期间 —— 这一点必须用真实渲染路径钉住，
 * 否则很容易误判成「孩子升关后进游戏必然卡死」（我第一版就这么判断错了，
 * 实测原始代码在本文件的两个用例下都是通过的）。
 *
 * 两个用例覆盖实际可达的两条路径：
 *   ① 记住的关卡 → 开局棋盘尺寸
 *   ② 本局升档 → 「再玩一次」后的棋盘尺寸（level 真的变了的那条路径）
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (p: Record<string, unknown>) => React.createElement('img', p),
}));
vi.mock('@/lib/sfx', () => ({ sfxComplete: vi.fn(), sfxClick: vi.fn() }));
// GameShell 的镇守萌可收官会念台词（playTts）——TTS 与关卡断言无关，
// mock 掉避免测试环境走真实三层语音策略（CI 上曾因此炸出
// 「the error was thrown after the test completed」）。
vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(() => Promise.resolve()),
  prefetchTtsBatch: vi.fn(),
}));

const recordGameResult = vi.fn(() => 2); // 本局打完升到第 2 关
vi.mock('@/lib/game-difficulty', () => ({
  getGameLevel: vi.fn(() => 1),
  setGameLevel: vi.fn(),
  getGameBest: vi.fn(() => 0),
  // 统计层（game-stats-client）会读 getGameStats：替身缺这一项会抛在页面 effect 里。
  getGameStats: vi.fn(() => ({ best: 0, plays: 0, level: 1, avg: 0 })),
  recordGameResult: (...a: unknown[]) => recordGameResult(...(a as [])),
}));

import GameShell from '@/components/GameShell';
import Schulte from '@/components/games/Schulte';

const LEVELS = [
  { name: '入门', tag: '3×3' },
  { name: '进阶', tag: '4×4' },
  { name: '高手', tag: '5×5' },
];

function cells(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('button'))
    .map((b) => Number(b.textContent))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function renderShell() {
  return render(
    <GameShell gameId="schulte" title="舒尔特方格" mokoKey="cometping" levels={LEVELS}>
      {({ onFinish, level }) => <Schulte onFinish={onFinish} level={level} />}
    </GameShell>
  );
}

const WAIT = { timeout: 5000 };

/**
 * 按顺序点 1..max；每点一下都等 React 把这一手提交到 DOM 再点下一个。
 * 以前是同步 for 循环连点——CI 慢机 + coverage 下 fireEvent 返回时 React 可能还没提交，
 * 下一次点击读到旧闭包里的 next，把正确的数字算成「点错」，整局永远走不到结算。
 */
async function tapSequence(container: HTMLElement, max: number) {
  for (let i = 1; i <= max; i++) {
    const btn = () =>
      container.querySelector<HTMLButtonElement>('[data-testid="schulte-cell-' + i + '"]');
    await waitFor(() => expect(btn(), '当前棋盘上没有数字 ' + i).toBeTruthy(), WAIT);
    fireEvent.click(btn()!);
    if (i < max) {
      await waitFor(() => expect(btn()?.dataset.done, '数字 ' + i + ' 还没点亮').toBe('1'), WAIT);
    }
  }
}

afterEach(() => {
  cleanup();
  recordGameResult.mockClear();
});

describe('GameShell × Schulte · 关卡变化', () => {
  it('记住的关卡生效：上次第 2 关 → 开局 4×4', async () => {
    const { container, getByText } = renderShell();
    await waitFor(() => expect(getByText(/开始游戏/)).toBeTruthy(), WAIT);
    fireEvent.click(getByText(/开始游戏/));
    await waitFor(() => expect(cells(container).length).toBe(9), WAIT);
  });

  it('⚠️ 升档后「再玩一次」，新一局必须是新关卡的棋盘', async () => {
    const { container, getByText } = renderShell();
    fireEvent.click(getByText(/开始游戏/));
    await waitFor(() => expect(cells(container).length).toBe(9), WAIT);

    // 通关本局（3×3 → 点满 1..9），触发 handleFinish → recordGameResult 返回 2
    await tapSequence(container, 9);

    await waitFor(() => expect(getByText(/再玩一次/)).toBeTruthy(), WAIT);
    expect(recordGameResult).toHaveBeenCalled();

    fireEvent.click(getByText(/再玩一次/));

    await waitFor(() => {
      const n = cells(container).length;
      expect(n, '升到第 2 关后仍是 ' + n + ' 格的旧棋盘').toBe(16);
    }, WAIT);
  });
});
