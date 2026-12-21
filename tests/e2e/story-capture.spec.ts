import { test, expect } from '@playwright/test';
import { captureSequence } from '../../src/lib/story-capture-game';

/**
 * 萌可剧情 · 捕捉演出回归（2026-12-21）。
 *
 * 事故：.page-enter 的进入动画带了 fill-mode: both，动画结束后 identity matrix 的 transform 一直
 * 留在包住全站的容器上，它成了 fixed 后代的包含块。孩子在故事页往下滚到章节卡再点「捕捉」时，
 * 星光收服仪式不再相对视口居中，而是相对整页高度定位——屏幕只剩一层黑幕，看不到「开始收服」。
 * 这里用接口桩把状态预置成「这一集已读、已答对、还没捕捉」（真实朗读依赖 TTS，headless 下不走），
 * 从滚动后的真实页面打开捕捉弹层，走完 3 颗星光，确认弹层与仪式按钮都在视口内。
 */
test.describe('萌可剧情 · 捕捉演出', () => {
  test('滚到章节卡再点捕捉，星光阵出现在视口内并能走完仪式', async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 无权限时忽略
      }
    });

    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);

    await page.route(/\/api\/module-progress\?/, (route) => route.fulfill({ json: { stars: 3 } }));
    await page.route(/\/api\/story\/progress$/, async (route) => {
      const resp = await route.fetch();
      const j = await resp.json();
      await route.fulfill({
        response: resp,
        json: { ...j, captured: [], read: ['ch1-love'], quiz: ['ch1-love'], nextIndex: 0 },
      });
    });
    await page.route(/\/api\/story\/capture$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mokoName: '爱心萌可', chapterId: 'ch1-love' }),
      })
    );

    await page.goto('/story');
    const captureBtn = page.getByRole('button', { name: /✨ 捕捉爱心萌可/ }).first();
    await expect(captureBtn).toBeVisible();
    await captureBtn.scrollIntoViewIfNeeded();
    // 事故只在页面滚动之后出现：先确认按钮确实在首屏之外
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    await captureBtn.click();
    const game = page.getByTestId('capture-game');
    await expect(game).toHaveAttribute('data-stage', 'intro');
    // 修之前这里在 y≈921（视口只有 727 高），按钮在屏幕外点不到
    const start = page.getByTestId('capture-start');
    await expect(start).toBeInViewport();
    await start.click();
    await expect(game).toHaveAttribute('data-stage', 'game');

    const seq = captureSequence('ch1-love');
    // 星光先闪 3 下（约 2.4s）才轮到你，等第一块可点
    await expect(page.getByTestId('capture-pad-' + seq[0])).toBeEnabled();
    for (const pad of seq) {
      await page.getByTestId('capture-pad-' + pad).click();
      await expect(page.getByTestId('capture-progress')).toContainText('/3');
    }
    await expect(page.getByTestId('capture-won')).toBeVisible();
    await expect(game).toHaveAttribute('data-stage', 'ceremony', { timeout: 5000 });

    // 聚光 → 立绘 → 台词 → 可交互（phase 4 在 2.55s 时到）
    await expect(page.getByTestId('capture-stars')).toBeInViewport();
    await expect(page.getByTestId('capture-castle')).toBeInViewport();
    const close = page.getByTestId('capture-close');
    await expect(close).toBeInViewport();
    await page.waitForTimeout(2800);
    await close.click();
    await expect(game).toHaveCount(0);
  });
});
