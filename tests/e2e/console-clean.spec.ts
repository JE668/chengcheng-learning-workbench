import { test, expect, type ConsoleMessage } from '@playwright/test';

/**
 * 浏览器控制台告警清零（2026-12-21）。
 *
 * 1. /login 水合：装饰星星曾用 Math.sin 浮点哈希 → Node 与浏览器末位不同 → hydration mismatch。
 *    现已改用整数哈希 prandAt（src/lib/deco-random.ts）。
 * 2. 未登录访问 /sw.js、/manifest.webmanifest、/offline.html 曾被 proxy 307 到 /login，
 *    登录页注册 SW 时拿到 HTML → 「script resource is behind a redirect」。
 *    现在 proxy 把这三项列为公开 PWA 资源。
 * 3. /home、/games 的首屏大图加 loading="eager" + fetchPriority="high"（不再报 LCP 告警）；
 *    MokoCarousel 首屏前 5 张、切页飞行萌可改 eager（它们才是实测的 LCP 元素）；
 *    飞行萌可补 object-cover（moko 图不是正方形，fill 拉伸会报 aspect ratio）；
 *    MokoIsland 头像内层补 relative（next/image fill 的直接父元素必须定位）。
 * 4. 首次交互解锁音频曾 new Audio('data:audio/mpeg;base64,...')，被 CSP media-src 拦截；
 *    现在改成 Blob + blob: URL（CSP 允许，不放松策略）。
 */
function watchConsole(page: import('@playwright/test').Page): string[] {
  const bad: string[] = [];
  const push = (m: ConsoleMessage) => {
    const t = m.text();
    if (m.type() === 'error') bad.push('[error] ' + t);
    else if (
      m.type() === 'warning' &&
      /hydration|did not match|Largest Contentful Paint|aspect ratio|invalid "position"|missing "sizes"|Service Worker 注册失败|behind a redirect/i.test(
        t
      )
    ) {
      bad.push('[warning] ' + t);
    }
  };
  page.on('console', (m) => {
    const before = bad.length;
    push(m);
    // 告警带上当时所在页面，失败时能直接看出是哪一页触发的
    if (bad.length > before && m.type() === 'warning') bad[bad.length - 1] += ' @ ' + page.url();
  });
  page.on('pageerror', (e) => bad.push('[pageerror] ' + e.message));
  return bad;
}

test.describe('浏览器控制台 · 登录页水合与 PWA 公共资源', () => {
  test('未登录打开 /login：无水合报错、无 SW 注册告警', async ({ page }) => {
    await page.context().clearCookies();
    const bad = watchConsole(page);
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.locator('input[name="username"]')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(bad).toEqual([]);
  });

  test('未登录也能直取 sw.js / manifest.webmanifest / offline.html；普通页面仍跳登录', async ({
    request,
  }) => {
    const sw = await request.get('/sw.js', { maxRedirects: 0 });
    expect(sw.status()).toBe(200);
    expect(await sw.text()).toContain('CACHE_VERSION');

    const manifest = await request.get('/manifest.webmanifest', { maxRedirects: 0 });
    expect(manifest.status()).toBe(200);
    expect(await manifest.text()).toContain('"name"');

    const offline = await request.get('/offline.html', { maxRedirects: 0 });
    expect(offline.status()).toBe(200);

    const home = await request.get('/home', { maxRedirects: 0 });
    expect([302, 307]).toContain(home.status());
    expect(home.headers()['location'] ?? '').toContain('/login');
  });
});

test.describe('浏览器控制台 · 登录后首屏与开游戏', () => {
  test('登录 → /home → /games → 开始一局：无 error、无 hydration / LCP / fill / CSP 告警', async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        // 无权限时忽略
      }
    });
    const bad = watchConsole(page);
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
    // 不用 networkidle：/home 在后台有持续请求（轮询/预取），CI 上永远等不到网络空闲
    await page.waitForLoadState('load');
    await page.waitForTimeout(1200);

    for (const path of ['/games', '/home']) {
      await page.goto(path, { waitUntil: 'load' });
      await page.waitForTimeout(800);
    }

    // 首次交互会触发 unlockAudioOnce（blob: URL）与游戏音效
    await page.goto('/games/make-ten?seed=777', { waitUntil: 'load' });
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('machine-dial')).toBeVisible();
    await page.waitForTimeout(1500);

    expect(bad).toEqual([]);
  });
});
