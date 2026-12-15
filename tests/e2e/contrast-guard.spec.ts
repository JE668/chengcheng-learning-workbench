import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

/**
 * 颜色对比度护栏（2026-11-29）。
 *
 * 背景：全站大量使用浅色品牌色（moko-violet #a78bfa、moko-rose #fb7185 等）做
 * 文字/按钮，白字或浅紫字落在白/奶油底上只有 1.4–2.8:1，肉眼几乎看不清。
 * 这类问题单测、普通 e2e、类型检查都不会报。
 *
 * 这里用 axe-core 的 color-contrast 规则守住已经清零的孩子端页面：
 * 一旦有人新增浅色字/浅底白字，CI 直接红灯并打印 selector。
 *
 * 覆盖两档视口：
 *   - 390×844 手机：全部孩子端页面（27 个）；
 *   - 834×1194 平板：侧栏在 md 以上才出现，必须单独扫（用户主要用 iPad / 小米平板）。
 *
 * 只在 chromium 跑：颜色与浏览器无关，跑 5 份只会拖慢 CI。
 */

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const PHONE_PAGES = [
  '/home',
  '/study',
  '/study/chinese',
  '/study/math',
  '/study/english',
  '/study/dictation',
  '/study/poem-fill',
  '/study/review',
  '/study/mistake-quest',
  '/study/trace',
  '/study/talk',
  '/study/picto',
  '/study/eye',
  '/daily-practice',
  '/castle',
  '/shop',
  '/games',
  '/games/make-ten',
  '/story',
  '/moko-house',
  '/my-tasks',
  '/record',
  '/badges',
  '/cert',
  '/textbook',
  '/algorithm',
  '/co-op',
  '/pinyin-blend',
];

const TABLET_PAGES = ['/home', '/study', '/castle', '/shop', '/record', '/textbook'];

async function loginAsChild(page: Page) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.fill('input[name="username"]', 'cara');
  await page.fill('input[name="password"]', '0000');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/home/);
}

async function collectContrastViolations(page: Page) {
  await expect(page.locator('main')).toBeVisible();
  await page.waitForTimeout(400);
  // ⚠️ 必须等入场动画跑完再测：`.fade-up`（globals.css `fadeUp 0.5s both`）在头 400ms 里
  // 把 opacity 从 0 拉到 1，axe 会按「半透明叠加后的实际颜色」算对比度 ——
  // 同一页面同一元素，跑在动画中途就红、跑在动画结束就绿，表现为随机 flake
  // （实测 rose-600 白字：静止 4.70:1 达标，opacity 0.9 时约 4.2:1 判失败）。
  await page.evaluate(async () => {
    // 只等**有限次**动画：mokoBounce / 眨眼这类 `infinite` 动画永远不会 finished，
    // 不加过滤会让 evaluate 一直挂到 60s 用例超时（第一次就是这么挂的）。
    const finite = document.getAnimations().filter((a) => {
      const timing = a.effect?.getComputedTiming?.();
      return !timing || timing.iterations !== Infinity;
    });
    await Promise.race([
      Promise.all(finite.map((a) => a.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  });
  // 再确认动画真的归位（`both` 填充 + 被取消的动画可能留下中间值）。
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    type AxeNode = { target: string[]; html: string };
    type AxeResult = { violations: { nodes: AxeNode[] }[] };
    const runner = (
      window as unknown as {
        axe: { run: (ctx: Document, opts: object) => Promise<AxeResult> };
      }
    ).axe;
    const result = await runner.run(document, { runOnly: ['color-contrast'] });
    return result.violations.flatMap((v) =>
      v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160) }))
    );
  });
}

function describeContrast(
  name: string,
  viewport: { width: number; height: number },
  paths: string[]
) {
  test.describe(`颜色对比度 · ${name}`, () => {
    test.use({ viewport });

    test.beforeEach(async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', '颜色与浏览器无关，chromium 跑一次即可');
      await loginAsChild(page);
    });

    for (const path of paths) {
      test(`${path} 无 contrast 违规`, async ({ page }) => {
        await page.goto(path);
        const violations = await collectContrastViolations(page);
        expect(
          violations,
          '颜色对比度不足（打开页面用 DevTools 检查这些元素）：\n' +
            violations.map((v) => `${v.target} → ${v.html}`).join('\n')
        ).toEqual([]);
      });
    }
  });
}

describeContrast('手机 390×844', { width: 390, height: 844 }, PHONE_PAGES);
describeContrast('平板 834×1194', { width: 834, height: 1194 }, TABLET_PAGES);
