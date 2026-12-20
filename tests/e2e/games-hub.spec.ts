import { test, expect } from '@playwright/test';

// 乐园目录：45 个小游戏平铺太长了，给孩子一条按学科 / 关键词找关的路。
test.describe('乐园目录 · 筛选与搜索', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    // 只清一次：不能挂 addInitScript，否则后面写进去的闯关流水会被每次 goto 清掉
    await page.evaluate(() => window.localStorage.clear());
  });

  test('按学科挑、搜关键词、空态一键清除', async ({ page }) => {
    await page.goto('/games');
    const count = page.getByTestId('games-count');
    const cards = page.locator('[data-testid^="games-card-"]');
    await expect(count).toHaveText('共 45 个游戏');
    await expect(cards).toHaveCount(45);

    // 点「数学」：只剩数学游戏，计数同步
    await page.getByTestId('games-chip-数学').click();
    await expect(page.getByTestId('games-chip-数学')).toHaveAttribute('data-active', '1');
    await expect(page.getByTestId('games-chip-全部')).toHaveAttribute('data-active', '0');
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(45);
    const subjects = await cards.evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-subject'))
    );
    for (const s of subjects) expect(s).toBe('数学');
    await expect(count).toHaveText('找到 ' + n + ' 个游戏');

    // 回「全部」搜「数独」：只留数独小岛
    await page.getByTestId('games-chip-全部').click();
    await page.getByTestId('games-search').fill('数独');
    await expect(page.getByTestId('games-card-sudoku-isle')).toBeVisible();
    await expect(cards).toHaveCount(1);
    await expect(count).toHaveText('找到 1 个游戏');

    // 搜不到：空态 + 一键清除筛选回到全量
    await page.getByTestId('games-search').fill('zzzz');
    await expect(page.getByTestId('games-empty')).toBeVisible();
    await expect(cards).toHaveCount(0);
    await expect(count).toHaveText('找到 0 个游戏');
    // 手机底部固定导航会盖住页面最底下的空态按钮：用筛选条里那枚清除按钮
    await expect(page.getByTestId('games-clear')).toBeVisible();
    await page.getByTestId('games-reset').click();
    await expect(count).toHaveText('共 45 个游戏');
    await expect(page.getByTestId('games-search')).toHaveValue('');
    await expect(page.getByTestId('games-chip-全部')).toHaveAttribute('data-active', '1');
    await expect(cards).toHaveCount(45);
    await expect(page.getByTestId('games-reset')).toHaveCount(0);
  });

  test('玩过之后首页出现「接着玩」，筛选时收起', async ({ page }) => {
    await page.goto('/games');
    await expect(page.getByTestId('games-recent')).toHaveCount(0);
    // 直接写闯关流水（与 recordRunLog 存的结构一致）：同一游戏两条只留最新，story-capture 不进目录
    await page.evaluate(() => {
      window.localStorage.setItem(
        'cc:gaRunLog:v1',
        JSON.stringify([
          { gameId: 'math-challenge', correct: 2, total: 5, score: 40, at: 1000 },
          { gameId: 'story-capture', correct: 1, total: 1, score: 10, at: 1100 },
          { gameId: 'tone-detective', correct: 4, total: 5, score: 60, at: 1200 },
          { gameId: 'math-challenge', correct: 5, total: 5, score: 88, at: 1300 },
        ])
      );
    });
    await page.reload();

    const recent = page.getByTestId('games-recent');
    await expect(recent).toBeVisible();
    await expect(page.getByTestId('games-recent-math-challenge')).toHaveCount(1);
    await expect(page.getByTestId('games-recent-math-challenge')).toContainText('上次 88 分');
    await expect(page.getByTestId('games-recent-tone-detective')).toContainText('上次 60 分');
    await expect(page.getByTestId('games-recent-story-capture')).toHaveCount(0);

    // 一筛选就收起，回到「全部」又回来
    await page.getByTestId('games-chip-数学').click();
    await expect(recent).toHaveCount(0);
    await page.getByTestId('games-chip-全部').click();
    await expect(recent).toBeVisible();

    // 接着玩卡片能直接进入那一关
    await page.getByTestId('games-recent-math-challenge').click();
    await expect(page).toHaveURL(/\/games\/math-challenge/);
    await expect(page.getByRole('button', { name: /开始游戏/ })).toBeVisible();
  });
});
