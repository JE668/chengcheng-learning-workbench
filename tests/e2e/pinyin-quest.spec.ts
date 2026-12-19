import { test, expect } from '@playwright/test';

// 拼音闯关 GA 改造的端到端护栏（§54）：
// 旧版是「一周集训」（周历 + 今天的任务），新版是五关依次解锁的地图。
// 这里只锁三件事：首帧解锁状态对、点门就进关、台账能推着关卡往前走。
test.describe('拼音闯关 - 闯关机制', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  test('拼音闯关 - 空台账时只有第一关开着，擂台锁着', async ({ page }) => {
    await page.goto('/pinyin-quest');
    await expect(page.locator('[data-testid="pinyin-quest"]')).toBeVisible();
    await expect(page.getByText(/五关大冒险/)).toBeVisible();
    await expect(page.locator('[data-testid="quest-cleared"]')).toContainText('0/5');
    await expect(page.locator('[data-testid="quest-stars"]')).toHaveText('0');
    await expect(page.locator('[data-testid="quest-level-1"]')).toHaveAttribute(
      'data-unlocked',
      '1'
    );
    await expect(page.locator('[data-testid="quest-level-2"]')).toHaveAttribute(
      'data-unlocked',
      '0'
    );
    await expect(page.locator('[data-testid="quest-gate-1-boss"]')).toBeDisabled();
    await expect(page.locator('[data-testid="quest-gate-1-ear"]')).toBeEnabled();
    await expect(page.locator('[data-testid="quest-next"]')).toContainText('第 1 关');
  });

  test('拼音闯关 - 点第一关听辨就进听辨关', async ({ page }) => {
    await page.goto('/pinyin-quest');
    await page.getByRole('button', { name: '第 1 关 听辨' }).click();
    await expect(page.getByText(/双胞胎耳力/)).toBeVisible();
    await expect(page.getByText(/听一听，点出你听到的那个音/)).toBeVisible();
  });

  test('拼音闯关 - 台账里第一关三门各一星，第二关跟着解锁', async ({ page }) => {
    // 注意：beforeEach 里注册的 initScript 每次导航都会清 localStorage，
    // 所以这里必须用 addInitScript 在「清空之后」写台账，不能 evaluate + reload。
    const runs = ['ear', 'spell', 'boss'].map((mode) => ({
      date: '2026-12-19',
      paperId: 'p1',
      mode,
      score: 20,
      stars: 1,
      correct: 4,
      total: 4,
    }));
    await page.addInitScript((seed) => {
      try {
        window.localStorage.setItem('cc:pq:v1', JSON.stringify({ runs: seed, mistakes: {} }));
      } catch {
        // 跨域或无权限时忽略
      }
    }, runs);
    await page.goto('/pinyin-quest');
    await expect(page.locator('[data-testid="quest-level-1"]')).toHaveAttribute(
      'data-cleared',
      '1'
    );
    await expect(page.locator('[data-testid="quest-stars"]')).toHaveText('3');
    await expect(page.locator('[data-testid="quest-cleared"]')).toContainText('1/5');
    await expect(page.locator('[data-testid="quest-level-2"]')).toHaveAttribute(
      'data-unlocked',
      '1'
    );
    await expect(page.locator('[data-testid="quest-gate-2-ear"]')).toBeEnabled();
  });
});
