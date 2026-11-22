import { test, expect } from '@playwright/test';

/**
 * Clay 视觉回归测试（方案 B ③）
 *
 * 目的：
 * 1. 锁定孩子端 / 家长端关键页面截图，防止 ClayCard 主题、间距、阴影被误改。
 * 2. 用像素级对比兜住「dev 看着对但 build 出来跑偏」的回归。
 * 3. 跑通后可加入 CI 的 precheck/e2e-visual job（可选，先用本地脚本）。
 *
 * 局限：
 * - 只在 chromium 跑（其他浏览器字体渲染差异大，会有假阳性）。
 * - 首次运行会用当前截图作为基线；后续改动需
 *   `pnpm exec playwright test tests/e2e/visual.spec.ts --update-snapshots` 更新。
 * - 截图基线存 tests/e2e/visual.spec.ts-snapshots/，需入 git 才有意义。
 */

test.describe('Clay 视觉基线', () => {
  // 视觉基线只在本地跑：
  // 1. Linux/macOS 字体渲染差异大，跨平台快照必然假阳性。
  // 2. CI 首次跑无 baseline，toHaveScreenshot 会因快照不存在而 fail。
  // 3. 本地迭代用 --update-snapshots 维护基线，提交到 git 作为回归对比源。
  test.skip(!!process.env.CI, '视觉基线只在本地跑，CI 因字体差异跳过');
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    '视觉基线只在 chromium 跑，避免字体差异假阳性'
  );

  test('孩子端首页 · Claymorphism 萌可家族', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });

    // 等萌可家族标题出现（异步服务端组件可能慢）
    await expect(page.getByText('萌可家族')).toBeVisible({ timeout: 15_000 });

    // 等字体和图片加载
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500); // 等字体和 RSC 流完成

    await expect(page).toHaveScreenshot('child-home-candy.png', {
      fullPage: true,
      maxDiffPixels: 200,
      threshold: 0.2,
    });
  });

  test('家长端看板 · candy 主题 stats 卡', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'parent');
    await page.fill('input[name="password"]', '12345678');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });

    await expect(page.getByRole('heading', { name: /爸爸妈妈看板/ })).toBeVisible();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500); // 等字体和 RSC 流完成

    await expect(page).toHaveScreenshot('parent-dashboard-candy.png', {
      fullPage: true,
      maxDiffPixels: 200,
      threshold: 0.2,
    });
  });
});
