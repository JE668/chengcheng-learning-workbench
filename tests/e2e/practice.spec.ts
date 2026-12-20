import { test, expect } from '@playwright/test';

// 🎯 练习局：结算页复盘点名了「常错第 3 声」，点进去只练这一类 ——
// 这种局不领服务端种子（题序被重排过，服务端按原序重放会对不上），也不计分。
test.describe('练习局 × 只练这一类', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    await page.evaluate(() => window.localStorage.clear());
  });

  test('带 focus 进来会标明练习局，开局不领服务端种子', async ({ page }) => {
    const runs: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/games/run')) runs.push(req.url());
    });
    await page.goto('/games/tone-detective?focus=' + encodeURIComponent('第 3 声'));
    await expect(page.getByTestId('ga-practice')).toContainText('只练「第 3 声」');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('ga-hud')).toBeVisible();
    await page.waitForTimeout(500);
    expect(runs).toEqual([]);
  });
});
