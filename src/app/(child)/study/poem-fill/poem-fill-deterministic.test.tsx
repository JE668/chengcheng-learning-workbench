/**
 * 古诗填空 · 首帧确定性回归。
 * 事故：candidates 用 Math.random() 洗牌 → SSR 与客户端首帧候选字卡顺序不同，
 * 生产环境直接抛 React #418（hydration 文本不一致）。
 * 修复：种子由诗内容派生，用 makeRng 洗牌；本测试钉住「两次渲染（不同 Math.random）输出相同」+ 真实 hydrate 无报错。
 */
import React, { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/speak', () => ({ speakZh: vi.fn(), praise: vi.fn() }));

import PoemFillPage from '@/app/(child)/study/poem-fill/page';

beforeEach(() => {
  // React 19 的 act() 需要这个全局标志（hydrateRoot 的副作用刷新走 act）
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({}) }))
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('古诗填空 · SSR 与客户端首帧一致', () => {
  it('Math.random 取不同值，服务端渲染出的候选字卡顺序完全相同', () => {
    const spy = vi.spyOn(Math, 'random');
    spy.mockReturnValue(0.01);
    const a = renderToString(<PoemFillPage />);
    spy.mockReturnValue(0.99);
    const b = renderToString(<PoemFillPage />);
    expect(a).toBe(b);
  });

  it('hydration 不产生 #418 文本不一致错误', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<PoemFillPage />);
    const problems: string[] = [];
    const errSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      problems.push(args.map(String).join(' '));
    });
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <PoemFillPage />, {
        onRecoverableError: (e) => problems.push(String(e)),
      });
    });
    expect(problems).toEqual([]);
    expect(errSpy).toBeDefined();
    await act(async () => {
      root?.unmount();
    });
  });
});
