import { test, expect } from '@playwright/test';

// 游戏改版（数字传送带 / 翻牌记忆）的端到端护栏：
// 单测只能验证组件内部状态，真实浏览器里还要确认舞台渲染、首帧确定性、
// 以及「点一下就有反馈」这条 GA 核心体验确实成立。
test.describe('小游戏 - 街机机制', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  test('计算挑战 - 数字传送带可以接箱子凑数', async ({ page }) => {
    await page.goto('/games/math-challenge?seed=5');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const crates = page.locator('[data-testid="crate"]');
    await expect(crates).toHaveCount(6);
    await expect(page.getByText(/^凑出$/)).toBeVisible();
    await expect(page.getByText(/车厢里 0 \//)).toBeVisible();

    await crates.first().click();
    await expect(page.getByText(/车厢里 [1-9]\d* \//)).toBeVisible();
  });

  test('识字配对 - 翻牌记忆开局扣着、翻开见字', async ({ page }) => {
    await page.goto('/games/character-match?seed=5');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const cards = page.locator('[data-testid="card"]');
    await expect(cards).toHaveCount(12);
    await expect(page.getByText(/配对 0\/6/)).toBeVisible();

    await cards.first().click();
    await expect(cards.first()).toHaveAttribute('data-open', '1');
  });
});
