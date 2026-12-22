import { test, expect } from '@playwright/test';

// 乐园目录：46 个小游戏平铺太长了，给孩子一条按学科 / 关键词找关的路。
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
    await expect(count).toHaveText('共 46 个游戏');
    await expect(cards).toHaveCount(46);

    // 点「数学」：只剩数学游戏，计数同步
    await page.getByTestId('games-chip-数学').click();
    await expect(page.getByTestId('games-chip-数学')).toHaveAttribute('data-active', '1');
    await expect(page.getByTestId('games-chip-全部')).toHaveAttribute('data-active', '0');
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(46);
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
    await expect(count).toHaveText('共 46 个游戏');
    await expect(page.getByTestId('games-search')).toHaveValue('');
    await expect(page.getByTestId('games-chip-全部')).toHaveAttribute('data-active', '1');
    await expect(cards).toHaveCount(46);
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
      window.localStorage.setItem('cc:gaRecent:v1:math-challenge', JSON.stringify([40, 60, 88]));
    });
    await page.reload();

    const recent = page.getByTestId('games-recent');
    await expect(recent).toBeVisible();
    await expect(page.getByTestId('games-recent-math-challenge')).toHaveCount(1);
    await expect(page.getByTestId('games-recent-math-challenge')).toContainText('上次 88 分');
    await expect(page.getByTestId('games-recent-tone-detective')).toContainText('上次 60 分');
    // 抓了最近五次成绩的游戏在卡片里带小柱条，没有记录的就不画
    const spark = page.getByTestId('games-recent-math-challenge').getByTestId('recent-spark');
    await expect(spark).toBeVisible();
    await expect(spark).toHaveAttribute('data-count', '3');
    await expect(
      page.getByTestId('games-recent-tone-detective').getByTestId('recent-spark')
    ).toHaveCount(0);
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

  test('「今天先练这个」取这周错得最多的一类，一按直达练习局', async ({ page }) => {
    await page.goto('/games');
    await expect(page.getByTestId('today-pick')).toHaveCount(0);
    await page.evaluate(() => {
      window.localStorage.setItem(
        'cc:gaTagMiss:v1',
        JSON.stringify([{ gameId: 'tone-detective', tag: '第 3 声', wrong: 3, at: Date.now() }])
      );
    });
    await page.reload();
    const pick = page.getByTestId('today-pick');
    await expect(pick).toBeVisible();
    await expect(pick).toContainText('声调烤炉 · 第 3 声');
    await expect(pick).toContainText('这周错了 3 次');
    const go = page.getByTestId('today-pick-go');
    await expect(go).toContainText('去练这一类');
    await expect(go).toHaveAttribute(
      'href',
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
    await go.click();
    await expect(page).toHaveURL(/\/games\/tone-detective\?focus=/);
    await expect(page.getByTestId('ga-practice')).toHaveAttribute('data-tag', '第 3 声');
  });

  test('没玩过：只看还没玩过的关，能和学科叠加，再点关掉', async ({ page }) => {
    await page.goto('/games');
    await page.evaluate(() => {
      window.localStorage.setItem(
        'cc:gaRunLog:v1',
        JSON.stringify([
          { gameId: 'math-challenge', correct: 2, total: 5, score: 40, at: 1000 },
          { gameId: 'tone-detective', correct: 4, total: 5, score: 60, at: 1200 },
        ])
      );
    });
    await page.reload();
    const cards = page.locator('[data-testid^="games-card-"]');
    const toggle = page.getByTestId('games-unplayed');
    await expect(toggle).toContainText('没玩过');
    await expect(toggle).toContainText('44');
    await expect(toggle).toHaveAttribute('data-active', '0');
    await toggle.click();
    await expect(toggle).toHaveAttribute('data-active', '1');
    await expect(cards).toHaveCount(44);
    await expect(page.getByTestId('games-card-math-challenge')).toHaveCount(0);
    await expect(page.getByTestId('games-card-tone-detective')).toHaveCount(0);
    await expect(page.getByTestId('games-recent')).toHaveCount(0);
    await page.getByTestId('games-chip-数学').click();
    await expect(cards).toHaveCount(15);
    await expect(page.getByTestId('games-card-math-challenge')).toHaveCount(0);
    await page.getByTestId('games-chip-全部').click();
    await toggle.click();
    await expect(toggle).toHaveAttribute('data-active', '0');
    await expect(cards).toHaveCount(46);
  });

  test('专区入口收成宫格；今日三关入口带实时进度', async ({ page }) => {
    await page.goto('/games');
    const grid = page.getByTestId('games-entries');
    await expect(grid).toBeVisible();
    for (const id of [
      'quest-entry',
      'growth-entry',
      'adventure-entry',
      'story-entry',
      'pinyin-entry',
      'xiangqi-entry',
    ]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.getByTestId('quest-entry-progress')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('quest-entry-line')).toHaveText('三科各一关，跑完盖徽章');

    // 只跑了一站：点亮一颗并写今日 1/3
    const day = await page.evaluate(() => {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, '0');
      const key = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      window.localStorage.setItem(
        'cc:quest:v1',
        JSON.stringify({ days: { [key]: [0] }, badges: [] })
      );
      return key;
    });
    expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await page.reload();
    await expect(page.getByTestId('quest-entry-progress')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('quest-entry-dot-0')).toHaveAttribute('data-done', '1');
    await expect(page.getByTestId('quest-entry-dot-1')).toHaveAttribute('data-done', '0');
    await expect(page.getByTestId('quest-entry-line')).toHaveText('今日 1/3 · 接着跑');

    // 三站全跑完
    await page.evaluate((k) => {
      window.localStorage.setItem(
        'cc:quest:v1',
        JSON.stringify({ days: { [k]: [0, 1, 2] }, badges: [k] })
      );
    }, day);
    await page.reload();
    await expect(page.getByTestId('quest-entry-progress')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('quest-entry-line')).toHaveText('今日三关跑完了 ✓');

    // 入口点进去还是那条路线
    await page.getByTestId('quest-entry').click();
    await expect(page).toHaveURL(/\/games\/quest/);
    await expect(page.getByTestId('quest-stage-0')).toBeVisible();
  });
});
