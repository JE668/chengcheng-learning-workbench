import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen, waitFor } from '@testing-library/react';

/**
 * 服务端权威判分的「整局闭环」集成测试（jsdom 内不出浏览器）：
 *   GameShell 开局 POST /api/games/run 领 runId + seed（seed 固定 5）
 *   → 真实渲染 PinyinSpell，连点 10 次错选项把电量耗光
 *   → 组件把作答流水交给 GameShell，POST /api/games/run/finish
 *   → 测试里的 finish mock 直接调用 verifyGameRun(seed=5, level=1, actions) 重放
 * 断言：组件实际录到的流水能被服务端校验器接受（不是 null），结算展示服务端返回的分。
 *
 * ⚠️ 时序：GameShell 的 setStarted(true) 发生在 await fetch 之后（act 外），测试环境里新挂载
 * 组件的被动 effect（按 run seed 重出题）可能晚一拍才 flush —— 直接点第一题会点到挂载前用
 * baseSeed 出的那道占位题。所以每次点击前都 waitFor 题面已经切到当前种子题序的题。
 */
vi.mock('next/image', () => ({
  default: (p: Record<string, unknown>) => React.createElement('img', p),
}));
vi.mock('@/lib/sfx', () => ({
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));
vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(() => Promise.resolve()),
  prefetchTtsBatch: vi.fn(),
  speakPinyin: vi.fn(),
  speakZh: vi.fn(),
  speakEn: vi.fn(),
  cancelTts: vi.fn(),
}));
vi.mock('@/lib/game-difficulty', () => ({
  getGameLevel: vi.fn(() => 1),
  setGameLevel: vi.fn(),
  getGameBest: vi.fn(() => 0),
  // 统计层（game-stats-client）会读 getGameStats：替身缺这一项会抛在页面 effect 里。
  getGameStats: vi.fn(() => ({ best: 0, plays: 0, level: 1, avg: 0 })),
  recordGameResult: vi.fn(() => 1),
}));

import GameShell from '@/components/GameShell';
import PinyinSpell from '@/components/games/PinyinSpell';
import { makeRng } from '@/lib/ga-engine';
import { makeQ } from '@/lib/game-rules/pinyin-spell';
import { verifyGameRun } from '@/lib/game-verify';
import { getGameActions, resetGameRunForTests } from '@/lib/game-run-client';

const SEED = 5;
const LEVELS = [{ name: '入门', tag: '拼一拼' }];

/** 等题面切到指定题（组件按 run seed 重出题之后才算就绪）。 */
async function waitForQuestion(q: ReturnType<typeof makeQ>) {
  const prompt = `${q.init} ＋ ${q.toneFinal} ＝ ?`;
  await waitFor(() => expect(document.body.textContent || '').toContain(prompt));
}

function renderFlow() {
  return render(
    <GameShell gameId="pinyin-spell" title="拼音拼一拼" mokoKey="courageping" levels={LEVELS}>
      {({ onFinish, started, level }) =>
        started ? <PinyinSpell onFinish={onFinish} level={level} /> : null
      }
    </GameShell>
  );
}

beforeEach(() => {
  localStorage.clear();
  resetGameRunForTests();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetGameRunForTests();
});

describe('GameShell × 服务端权威判分闭环', () => {
  it('真实游戏流水被服务端重放接受，结算分取服务端结果', async () => {
    let finishBody: { runId?: string; actions?: unknown[] } | null = null;
    let verified: ReturnType<typeof verifyGameRun> = null;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (url.endsWith('/api/games/run')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            runId: 'run-flow-1',
            gameId: 'pinyin-spell',
            level: 1,
            seed: SEED,
          }),
        };
      }
      if (url.endsWith('/api/games/run/finish')) {
        finishBody = body;
        verified = verifyGameRun('pinyin-spell', SEED, 1, body.actions, 8);
        const score = verified ? verified.score : 0;
        return {
          ok: verified !== null,
          status: verified ? 200 : 400,
          json: async () =>
            verified
              ? { ok: true, score, gained: score, message: `游戏完成，获得 ${score} 积分！` }
              : { ok: false, error: '对局数据校验未通过，本局成绩未入账' },
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    // 拼音题默认是积木机关；这里走「换成按钮选」的降级入口，方便按下标点选项。
    expect(screen.getByTestId('pinyin-blocks')).toBeTruthy();
    fireEvent.click(screen.getByTestId('machine-fallback'));

    // 与组件同源：同一颗种子出同样的题；每题故意点一个错的选项（10 次耗尽 10 格电）。
    const rng = makeRng(SEED);
    for (let i = 0; i < 10; i++) {
      const q = makeQ(rng);
      const wrong = q.options.find((f) => f !== q.target) || q.options[0];
      await waitForQuestion(q);
      fireEvent.click(screen.getByRole('button', { name: wrong }));
    }

    await waitFor(() => expect(finishBody).not.toBeNull());
    expect(finishBody!.runId).toBe('run-flow-1');
    expect(Array.isArray(finishBody!.actions)).toBe(true);
    expect((finishBody!.actions as unknown[]).length).toBe(10);
    expect(verified).toEqual({ ok: true, score: 0, correct: 0, total: 10 });
    await waitFor(() => expect(screen.getByText('游戏完成，获得 0 积分！')).toBeTruthy());
  });

  it('答对时服务端重放的分与客户端一致（同 seed 同题序）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/games/run')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              runId: 'run-flow-2',
              gameId: 'pinyin-spell',
              level: 1,
              seed: SEED,
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    await waitFor(() => expect(screen.getByTestId('moko-coach')).toBeTruthy());
    // 拼音题默认是积木机关；这里走「换成按钮选」的降级入口，方便按下标点选项。
    expect(screen.getByTestId('pinyin-blocks')).toBeTruthy();
    fireEvent.click(screen.getByTestId('machine-fallback'));

    const rng = makeRng(SEED);
    for (let i = 0; i < 10; i++) {
      const q = makeQ(rng);
      await waitForQuestion(q);
      fireEvent.click(screen.getByRole('button', { name: q.target }));
    }
    // 答对回电 0.5（连击≥3 时 1.0），电量不会耗尽；把组件录到的 10 步流水
    // 直接喂给 finish 路由用的同一个校验函数：应全部合法、同分（连击分 325）。
    const replay = verifyGameRun('pinyin-spell', SEED, 1, getGameActions(), 20);
    expect(replay).toEqual({ ok: true, score: 325, correct: 10, total: 10 });
  });
});
