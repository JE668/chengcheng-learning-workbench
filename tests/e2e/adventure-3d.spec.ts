import { test, expect } from '@playwright/test';

// 萌可冒险地图 · 3D 低面微缩浮岛（/games/adventure）。
// 画布只做氛围与点选；这里的断言全部落在真实 DOM 按钮/卡片上，WebGL 不可用时自动走降级路径。
test.describe('萌可冒险地图 · 3D 浮岛', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.evaluate(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  test('浮岛舞台：3D 画布或降级提示二选一，HUD 带进度，五个区域按钮都在', async ({ page }) => {
    await page.goto('/games/adventure');
    await expect(page.getByTestId('adventure-3d')).toBeVisible();
    await expect(page.getByTestId('adventure-3d-progress')).toContainText('已通关');
    // three 是路由级异步 chunk：等画布或降级提示出现其一。
    const stage = page.locator(
      '[data-testid="adventure-3d-canvas"], [data-testid="adventure-3d-fallback"]'
    );
    await expect(stage).toHaveCount(1, { timeout: 15000 });
    const hasCanvas = await page.locator('[data-testid="adventure-3d-canvas"]').count();
    const hasFallback = await page.locator('[data-testid="adventure-3d-fallback"]').count();
    expect(hasCanvas + hasFallback).toBe(1);
    for (let i = 0; i < 5; i++) {
      await expect(page.getByTestId('adventure-zone-btn-' + i)).toBeVisible();
    }
  });

  test('点区域按钮弹卡片：解锁区直达下一关，锁定区给原因并可关闭', async ({ page }) => {
    await page.goto('/games/adventure');
    await page.getByTestId('adventure-zone-btn-0').click();
    const card = page.getByTestId('adventure-zone-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText('第 1 区');
    await expect(card).toContainText('拼音码头');
    await expect(card).toContainText('已通关');
    await expect(page.getByTestId('adventure-zone-cta')).toHaveAttribute('href', /\/games\//);
    await expect(page.getByTestId('adventure-zone-lock')).toHaveCount(0);

    // 第 5 区初始未解锁：给锁定原因 + 回看本区列表的锚点。
    await page.getByTestId('adventure-zone-btn-4').click();
    await expect(page.getByTestId('adventure-zone-lock')).toContainText('🔒');
    await expect(page.getByTestId('adventure-zone-cta')).toHaveAttribute('href', '#layer-5');
    await expect(page.getByTestId('adventure-zone-cta')).toContainText('查看本区关卡');

    await page.getByTestId('adventure-zone-close').click();
    await expect(page.getByTestId('adventure-zone-card')).toHaveCount(0);
    await expect(page.getByTestId('adventure-zone-btn-0')).toHaveAttribute('aria-pressed', 'false');
  });

  test('镜头书签与键盘 1/2/3 可切视角，区域按钮带进度 aria-label', async ({ page }) => {
    await page.goto('/games/adventure');
    test.skip(
      (await page.getByTestId('adventure-3d-fallback').count()) > 0,
      '当前环境没有 WebGL，跳过镜头切换'
    );
    const overview = page.getByTestId('adventure-cam-overview');
    const castle = page.getByTestId('adventure-cam-castle');
    await expect(overview).toHaveAttribute('aria-pressed', 'true');
    await castle.click();
    await expect(castle).toHaveAttribute('aria-pressed', 'true');
    await expect(overview).toHaveAttribute('aria-pressed', 'false');

    // 键盘 2 切到「码头集市」镜头
    await page.keyboard.press('2');
    await expect(page.getByTestId('adventure-cam-low')).toHaveAttribute('aria-pressed', 'true');
    // 区域按钮带进度/锁定 aria-label
    await expect(page.getByTestId('adventure-zone-btn-0')).toHaveAttribute('aria-label', /已通关/);
    await expect(page.getByTestId('adventure-zone-btn-4')).toHaveAttribute('aria-label', /未解锁/);
  });
});
