import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import LoginPage from './page';
import { prandAt } from '@/lib/deco-random';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

/**
 * 回归：登录页 12 颗装饰星星曾在渲染期用 Math.sin 浮点哈希（seededUnit）派生 style。
 * 注释声称「服务端与客户端结果完全相同」，实测 Node 与浏览器 Math.sin 末位不同
 * （top 服务端 88.3752% vs 浏览器 88.37518571524924%）→ React 报 hydration mismatch。
 * 现在改用整数哈希 prandAt（Math.imul / 位运算，跨引擎逐位一致）。
 */
describe('登录页装饰星星 · 确定性水合', () => {
  it('两次服务端预渲染输出完全相同', () => {
    const a = renderToString(<LoginPage />);
    const b = renderToString(<LoginPage />);
    expect(a).toBe(b);
  });

  it('12 颗星的 top/left 由整数哈希 prandAt 派生（防回退到浮点哈希）', () => {
    const html = renderToString(<LoginPage />);
    // 首颗星：top = prandAt(0, 1) * 90 + '%'，left = prandAt(0, 2) * 90 + '%'
    expect(html).toContain('top:' + prandAt(0, 1) * 90 + '%');
    expect(html).toContain('left:' + prandAt(0, 2) * 90 + '%');
    // 第二颗星：确保是逐颗派生而不是常量
    expect(html).toContain('top:' + prandAt(1, 1) * 90 + '%');
    // 五颗不同 emoji 轮转出现
    for (const ch of ['✨', '⭐', '💫', '🌟', '🦋']) expect(html).toContain(ch);
  });
});
