// 见 vitest.setup.ts 的同名说明：主入口只扩展 Jest 的 expect 类型，
// 这里必须用 /vitest 入口才能让 toBeInTheDocument 等匹配器在 tsc 下可见
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { ClayButton } from '@/components/design-system/ClayButton';
import { ClayInput } from '@/components/design-system/ClayInput';

/**
 * 无障碍护栏（第六轮评审 P2-2 迁移）。
 *
 * 原名 src/components/atomic/a11y.test.tsx，测的是 atomic/Button、atomic/Input ——
 * 而那两个组件**生产引用为 0**（只被这份测试自己 import）。也就是说：
 * 1140 条用例里唯一在跑 axe 的测试，测的是一段死代码。
 * 现在改测真正渲染给孩子和家长看的 ClayButton / ClayInput，断言文字不变。
 */

async function checkA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: true },
      label: { enabled: true },
      'button-name': { enabled: true },
      'link-name': { enabled: true },
      'image-alt': { enabled: true },
      'aria-valid-attr': { enabled: true },
      'aria-required-attr': { enabled: true },
      'aria-roles': { enabled: true },
      'focus-order-semantics': { enabled: true },
    },
  });
  return results;
}

describe('Accessibility Tests with axe-core', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  describe('ClayButton', () => {
    it('should have no accessibility violations', async () => {
      render(<ClayButton>测试按钮</ClayButton>, { container });
      const results = await checkA11y(container);
      expect(results.violations).toHaveLength(0);
    });

    it('should be keyboard accessible', async () => {
      render(<ClayButton>键盘可达</ClayButton>, { container });
      const button = screen.getByRole('button', { name: /键盘可达/ });
      expect(button).toBeInTheDocument();
      expect(button).not.toHaveAttribute('tabindex', '-1');
    });
  });

  describe('ClayInput', () => {
    it('should have no accessibility violations', async () => {
      render(<ClayInput label="用户名" placeholder="请输入用户名" />, { container });
      const results = await checkA11y(container);
      expect(results.violations).toHaveLength(0);
    });

    it('should associate label with input', async () => {
      render(<ClayInput label="邮箱" type="email" />, { container });
      const input = screen.getByLabelText(/邮箱/);
      expect(input).toBeInTheDocument();
    });

    it('should announce error message', async () => {
      render(<ClayInput label="密码" error="密码不能为空" />, { container });
      const results = await checkA11y(container);
      expect(results.violations).toHaveLength(0);

      const errorMsg = screen.getByRole('alert');
      expect(errorMsg).toHaveTextContent(/密码不能为空/);
      // 错误文案必须被 aria-describedby 关联到输入框，否则读屏用户听不到原因
      const input = screen.getByLabelText(/密码/);
      expect(input.getAttribute('aria-describedby')).toBe(errorMsg.id);
      expect(input.getAttribute('aria-invalid')).toBe('true');
    });
  });
});
