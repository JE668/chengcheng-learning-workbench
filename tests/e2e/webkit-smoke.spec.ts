import { test, expect, type Page } from '@playwright/test';

/**
 * WebKit / iPad 关键路径冒烟。
 *
 * 项目主要使用设备是 iPad（Safari / WebKit），但完整 E2E 在 CI 只跑 Chromium。
 * 这里挑几条最高频、最不容易受数据影响的路径，在 iPad Pro 11 视口下跑一遍，
 * 用来尽早发现 Safari 特有的渲染 / 交互 / 存储问题；完整 WebKit 回归留待后续定时任务。
 *
 * 本文件只由 playwright.config.ts 的 `webkit-smoke` 项目执行，其它项目 testIgnore。
 */
async function loginAsChild(page: Page) {
  await login(page, 'cara', '0000', /\/home/);
}

async function login(page: Page, username: string, password: string, target: RegExp) {
  await page.goto('/login');
  // WebKit 首屏 hydration 比 Chromium 慢：等资源加载完再填表，避免受控输入被重置/提交落空
  await page.waitForLoadState('networkidle');
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(target, { timeout: 30000 });
}

test.describe('WebKit / iPad 关键路径', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
  });

  test('孩子登录 -> 首页 -> 每日一练开始闯关', async ({ page }) => {
    await loginAsChild(page);
    await expect(page.getByRole('heading', { name: /你好呀/ })).toBeVisible();

    await page.goto('/daily-practice');
    await expect(page.getByText('攻略')).toBeVisible();
    await expect(page.getByTestId('stage-map')).toBeVisible();

    await page.getByTestId('start-quest').click();
    await expect(page.getByTestId('quest-hud')).toBeVisible();
    await expect(page.getByTestId('courage')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('machine-hint')).toBeVisible();
  });

  test('孩子登录 -> 城堡页正常渲染', async ({ page }) => {
    await loginAsChild(page);
    await page.goto('/castle');
    await expect(page.getByRole('heading', { name: /萌可城堡/ })).toBeVisible();
  });

  test('家长登录 -> 看板 -> 设置页改密卡片', async ({ page }) => {
    await login(page, 'parent', '12345678', /\/dashboard/);
    await expect(page.getByRole('heading', { name: /爸爸妈妈看板/ })).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByTestId('child-password-card')).toBeVisible();
    await expect(page.getByRole('button', { name: '保存修改' })).toBeVisible();
  });
});
