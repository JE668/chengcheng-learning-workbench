/**
 * 「选项顺序在同题内保持稳定」的回归测试。
 *
 * ## 缺陷模式（本项目最集中的一类）
 * 把 `shuffle(...)` / `sort(() => Math.random())` 直接写在**渲染函数体内**，
 * 于是任何 state 更新都会重新洗牌 —— 孩子点击选项的瞬间，高亮项会
 * 跳位到另一个选项上（`setPicked(w)` → 重渲染 → 重新洗牌）。
 * 同时 SSR 首帧与客户端首帧顺序不同，还会触发 hydration 不匹配。
 *
 * 修复方式是按项目既有约定：首帧确定性 + `useMemo` 缓存
 * （与 ChineseModules 的 `shuffle: false` + 挂载后随机同一思路）。
 *
 * 这些断言在修复前必然失败。
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react';

const speakMock = vi.fn();
vi.mock('@/lib/speak', () => ({
  speakZh: (...a: unknown[]) => speakMock(...a),
  speakEn: (...a: unknown[]) => speakMock(...a),
  praise: vi.fn(),
  playTts: vi.fn(async () => {}),
  playTtsEnd: vi.fn(async () => {}),
  prefetchTtsBatch: vi.fn(),
}));
vi.mock('@/lib/module-progress', () => ({
  useModuleProgress: () => ({
    record: vi.fn(),
    data: { stars: 0, best: 0, rounds: 0, lastPlayed: 0 },
    loaded: true,
  }),
}));
vi.mock('@/lib/mistake-logger', () => ({
  useMistakeLogger: () => vi.fn(),
}));

/** 取当前 DOM 里所有选项按钮的文字，顺序即渲染顺序。 */
function optionTexts(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.grid button')).map(
    (b) => b.textContent?.trim() ?? ''
  );
}

describe('选项顺序稳定性 · 点击后不跳位', () => {
  beforeEach(() => {
    cleanup();
    speakMock.mockClear();
  });
  afterEach(cleanup);

  it('ToneModule：点击选项后，同一题的选项顺序不变', async () => {
    const { ToneModule } = await import('@/components/study/ToneQuiz');
    const { container } = render(<ToneModule />);

    const before = optionTexts(container);
    expect(before.length).toBeGreaterThan(1);

    // 点击第一个选项 → setSelected 触发重渲染
    const buttons = container.querySelectorAll('.grid button');
    fireEvent.click(buttons[0]);

    // 关键断言：重渲染后选项顺序**必须完全一致**
    await waitFor(() => {
      expect(optionTexts(container), '点击后选项发生了重排').toEqual(before);
    });
  });

  it('PositionModule：点击选项后选项顺序不变', async () => {
    const { PositionModule } = await import('@/components/study/MathExtra');
    const { container } = render(<PositionModule />);

    const before = optionTexts(container);
    expect(before.length).toBeGreaterThan(1);

    const buttons = container.querySelectorAll('button');
    // 跳过「听一听」等非选项按钮，找到第一个网格选项
    const optButtons = Array.from(buttons).filter((b) =>
      before.includes(b.textContent?.trim() ?? '')
    );
    fireEvent.click(optButtons[0]);

    await waitFor(() => {
      expect(optionTexts(container), '点击后选项发生了重排').toEqual(before);
    });
  });

  it('SolidShapeModule：点击选项后选项顺序不变', async () => {
    const { SolidShapeModule } = await import('@/components/study/MathExtra');
    const { container } = render(<SolidShapeModule />);

    const before = optionTexts(container);
    expect(before.length).toBeGreaterThan(1);

    const optButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      before.includes(b.textContent?.trim() ?? '')
    );
    fireEvent.click(optButtons[0]);

    await waitFor(() => {
      expect(optionTexts(container), '点击后选项发生了重排').toEqual(before);
    });
  });

  it('StudyQuiz 服务端判分：选项来自 /run，判定前后同一题选项顺序不变', async () => {
    const { EnListenPicModule } = await import('@/components/study/EnglishListen');
    const json = (payload: unknown) =>
      ({ ok: true, status: 200, json: async () => payload }) as unknown as Response;
    let resolveAnswer: ((r: Response) => void) | null = null;
    const answerPromise = new Promise<Response>((resolve) => {
      resolveAnswer = resolve;
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/module-progress/run')) {
        return Promise.resolve(
          json({
            ok: true,
            runId: 'run-opt-1',
            seed: 11,
            moduleKey: 'en-listen-pic',
            variant: 'default',
            roundSize: 8,
            items: [
              {
                prompt: { t: 'text', text: '🔊 听到什么，选对应的图片' },
                speakEn: 'cat',
                options: ['🐱', '🐶', '🐟', '🐮'],
                kind: '听音选图',
              },
            ],
          })
        );
      }
      if (url.includes('/api/module-progress/answer')) {
        expect(JSON.parse(String(init?.body ?? '{}'))).toMatchObject({
          runId: 'run-opt-1',
          index: 0,
          option: '🐱',
        });
        return answerPromise;
      }
      return Promise.reject(new Error('unexpected fetch ' + url));
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { container, getByText } = render(<EnListenPicModule />);
      await waitFor(() => expect(optionTexts(container).length).toBe(4));
      const before = optionTexts(container);
      expect(before, '首屏选项应来自服务端对局').toEqual(['🐱', '🐶', '🐟', '🐮']);
      fireEvent.click(container.querySelectorAll('.grid button')[0]);
      // 判定未回来：中性等待态，选项顺序不变
      await waitFor(() => expect(getByText(/正在判定/)).toBeTruthy());
      expect(optionTexts(container), '等待判定时选项发生了重排').toEqual(before);
      resolveAnswer!(
        json({
          ok: true,
          recorded: true,
          correct: false,
          answer: '🐶',
          right: 0,
          attempts: 1,
          answered: 0,
          currentIndex: 0,
          done: false,
          stars: 0,
          accuracy: 0,
          progress: null,
        })
      );
      await waitFor(() => expect(container.textContent).not.toContain('正在判定'));
      expect(optionTexts(container), '答题判定后选项发生了重排').toEqual(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
