import { test, expect, type Page } from '@playwright/test';

/**
 * 移动端 / 平板布局护栏（2026-11-29）。
 *
 * 背景：首页、萌可学堂曾出现「卡片内容贴边、标题被挤到换行甚至溢出」——根因是
 * `main` 常驻 `pr-28`（390px 手机正文只剩 262px），以及部分卡片没有内边距。
 * 这类问题不会让任何单测失败，e2e 也照常通过（页面能点、能跳转），只有人眼能发现。
 *
 * 用户主要用平板（iPad Pro 11 / 小米平板 8 Pro），所以手机 + 横竖屏平板都要守：
 *   1. 文档不出现横向滚动（scrollWidth == clientWidth）；
 *   2. main 的内容宽度不低于该视口的预期（防止再有人加回右侧大留白 / 侧栏过宽）；
 *   3. 每张 .felt-card / .clay-card 内部不发生横向溢出（内容不会顶出卡片）。
 *
 * 断言只依赖几何量，不依赖文案/像素，字体与系统差异不会造成误报。
 * 只在 chromium 跑：几何结论与浏览器无关，跑 5 份纯属浪费 CI 时间。
 */

const PAGES = ['/home', '/study', '/castle', '/shop', '/my-tasks', '/games', '/record'];

const VIEWPORTS = [
  { name: '手机 390×844', width: 390, height: 844, minMain: 350 },
  // iPad Pro 11：竖屏 834×1194，横屏 1194×834
  { name: 'iPad 竖屏 834×1194', width: 834, height: 1194, minMain: 560 },
  { name: 'iPad 横屏 1194×834', width: 1194, height: 834, minMain: 880 },
];

async function loginAsChild(page: Page) {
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
  await expect(page).toHaveURL(/\/home/);
}

for (const vp of VIEWPORTS) {
  test.describe(`布局 · ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test.beforeEach(async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', '几何护栏只需在 chromium 跑一次');
      await loginAsChild(page);
    });

    for (const path of PAGES) {
      test(`${path} 不横向溢出、正文宽度充足`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('main')).toBeVisible();
        // /shop 等页面卡片要等接口数据回来才渲染，先等第一张卡出现再量几何，
        // 否则会在「加载中」的空页面上统计到 0 张卡片，造成 flaky。
        await expect(page.locator('.felt-card, .clay-card').first()).toBeVisible({
          timeout: 15000,
        });

        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const main = document.querySelector('main');
          const cards = [...document.querySelectorAll('.felt-card, .clay-card')];
          const badCards = cards
            .filter((el) => el.scrollWidth > el.clientWidth + 2)
            .map((el) => ({
              cls: el.className.slice(0, 80),
              clientWidth: el.clientWidth,
              scrollWidth: el.scrollWidth,
            }));
          return {
            docClient: doc.clientWidth,
            docScroll: doc.scrollWidth,
            mainWidth: main?.clientWidth ?? 0,
            cardCount: cards.length,
            badCards,
          };
        });

        expect(metrics.docScroll, '页面出现横向滚动').toBeLessThanOrEqual(metrics.docClient + 1);
        expect(metrics.mainWidth, 'main 被侧栏/留白压窄').toBeGreaterThanOrEqual(vp.minMain);
        expect(metrics.cardCount, '页面没有找到卡片，布局护栏可能空转').toBeGreaterThan(0);
        expect(metrics.badCards, '卡片内容横向溢出').toEqual([]);
      });
    }
  });
}
