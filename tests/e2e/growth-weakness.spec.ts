import { test, expect } from '@playwright/test';

// 成长册的薄弱画像：颜色和「最该补的三关」都来自 localStorage 里的成绩，
// 所以这里先按真实存储格式喂一局，再确认页面真的把它算成了「很该补」。
test.describe('成长册 × 薄弱画像', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    await page.evaluate(() => window.localStorage.clear());
  });

  test('乐园进成长册能看到薄弱热力图与图例', async ({ page }) => {
    await page.goto('/games');
    await page.getByTestId('growth-entry').click();
    await expect(page.getByTestId('weakness-map')).toBeVisible();
    await expect(page.getByTestId('weakness-legend')).toContainText('很该补');
    await expect(page.getByTestId('weakness-grid')).toBeVisible();
  });

  test('停在低档又打不出最好成绩的游戏会被标成很该补', async ({ page }) => {
    await page.evaluate(() => {
      window.localStorage.setItem(
        'cc:gameDiff:v1:math-challenge',
        JSON.stringify({ level: 1, avg: 80, plays: 5 })
      );
      window.localStorage.setItem('cc:gameDiff:v1:math-challenge:best', '200');
      window.localStorage.setItem('cc:gaRecent:v1:math-challenge', JSON.stringify([90, 70]));
    });
    await page.goto('/growth');
    const tile = page.getByTestId('weakness-tile-math-challenge');
    await expect(tile).toHaveAttribute('data-band', 'veryWeak');
    await expect(page.getByTestId('weakness-top-0')).toContainText('计算挑战');
    await expect(page.getByTestId('weakness-top-0')).toContainText('回第 1 档');
  });

  test('这周的错题会排成「最该练的三类」，点进去就是只练这一类', async ({ page }) => {
    await page.evaluate(() => {
      const now = Date.now();
      window.localStorage.setItem(
        'cc:gaTagMiss:v1',
        JSON.stringify([
          { gameId: 'tone-detective', tag: '第 3 声', wrong: 3, at: now },
          { gameId: 'number-hop', tag: '十以内', wrong: 1, at: now - 86400000 },
        ])
      );
    });
    await page.goto('/growth');
    await expect(page.getByTestId('weekly-focus')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('weekly-focus-0')).toContainText('声调烤炉');
    await expect(page.getByTestId('weekly-focus-0')).toContainText('第 3 声');
    await expect(page.getByTestId('weekly-focus-0')).toContainText('错了 3 次');
    await expect(page.getByTestId('weekly-focus-go-0')).toHaveAttribute(
      'href',
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
    await page.getByTestId('weekly-focus-go-0').click();
    await expect(page.getByTestId('ga-practice')).toContainText('只练「第 3 声」');
  });
});
