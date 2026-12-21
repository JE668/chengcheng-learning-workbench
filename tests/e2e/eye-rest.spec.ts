import { test, expect } from '@playwright/test';

/**
 * 护眼休息设置 · 弹层居中（2026-12-21）。
 * 现象：点护眼小药丸后设置框不在视口中间，遮罩还压在底部导航下面。
 * 约束：ClayOverlay 通过 portal 挂在 document.body 下，不受 .page-enter 等动画容器的
 * transform / 层叠上下文影响；fixed inset-0 的遮罩铺满视口，卡片中心 = 视口中心。
 */
test.describe('护眼休息设置 · 弹层居中', () => {
  test('点护眼药丸，设置卡片在视口正中且盖住底部导航', async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        // 无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);

    await page.goto('/study');
    const pill = page.locator('button[title="护眼休息提醒设置"]');
    await expect(pill).toBeVisible();
    await expect(pill).toContainText(/\d{2}:\d{2}/);

    await pill.click();
    const dialog = page.locator('[aria-label="护眼休息设置"]');
    await expect(dialog).toBeVisible();

    const m = await dialog.evaluate((el) => {
      const card = el.firstElementChild as HTMLElement;
      const r = el.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const hit = document.elementFromPoint(innerWidth / 2, innerHeight - 24);
      return {
        portal: el.parentElement === document.body,
        inPageEnter: Boolean(el.closest('.page-enter')),
        overlay: { x: r.x, y: r.y, w: r.width, h: r.height },
        viewport: { w: innerWidth, h: innerHeight },
        dx: Math.abs(c.x + c.width / 2 - innerWidth / 2),
        dy: Math.abs(c.y + c.height / 2 - innerHeight / 2),
        bottomHitInsideDialog: hit !== null && el.contains(hit),
      };
    });
    expect(m.portal).toBe(true);
    expect(m.inPageEnter).toBe(false);
    expect(Math.abs(m.overlay.w - m.viewport.w)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.overlay.h - m.viewport.h)).toBeLessThanOrEqual(1);
    expect(m.dx).toBeLessThanOrEqual(1);
    expect(m.dy).toBeLessThanOrEqual(1);
    expect(m.bottomHitInsideDialog).toBe(true);

    await dialog.getByRole('button', { name: '确定' }).click();
    await expect(dialog).toBeHidden();
    await expect(pill).toBeVisible();
  });
});
