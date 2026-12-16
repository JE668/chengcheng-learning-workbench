import { test, expect } from '@playwright/test';

/**
 * 萌可剧情 · 正文按需加载（2026-12-16）。
 * 首屏只带章节元数据；正文段落 / tip / 小问题在展开章节时走 /api/story/chapter 取。
 */
test.describe('萌可剧情 · 正文按需加载', () => {
  test('首屏不取章节正文，展开章节才按需加载并显示', async ({ page }) => {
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

    const bodyRequests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/story/chapter?')) bodyRequests.push(r.url());
    });

    // e2e 库里孩子还没有任何模块星星，前几集会被「先拿一颗⭐」锁住。
    // 这里只把模块进度接口当成「已达成」，不改 .e2e-db 的真实数据。
    await page.route(/\/api\/module-progress\?/, (route) => route.fulfill({ json: { stars: 3 } }));

    await page.goto('/story');
    const openBtn = page.getByRole('button', { name: /读这一集|再读一遍/ }).first();
    await expect(openBtn).toBeVisible();
    // 还没展开任何章节，不该请求正文
    expect(bodyRequests).toHaveLength(0);

    const respPromise = page.waitForResponse((r) => r.url().includes('/api/story/chapter?'));
    await openBtn.click();
    const resp = await respPromise;
    expect(resp.status()).toBe(200);
    const body = (await resp.json()) as { paragraphs: string[] };
    expect(body.paragraphs.length).toBeGreaterThan(0);
    await expect(page.getByText(body.paragraphs[0])).toBeVisible();
  });
});
