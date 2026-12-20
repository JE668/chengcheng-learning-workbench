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

// 周报：每局结算由 useGaRun 落一条 cc:gaRunLog:v1；这里直接按存储格式喂 3 局这周 + 2 局前 7 天。
test.describe('成长册 × 本周正确率周报', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    await page.evaluate(() => window.localStorage.clear());
  });

  test('这周的闯关流水汇成周报，薄弱卡里的常错题型带上练习折线', async ({ page }) => {
    await page.evaluate(() => {
      const DAY = 86400000;
      const now = Date.now();
      const run = (gameId: string, correct: number, total: number, daysAgo: number) => ({
        gameId,
        at: now - daysAgo * DAY,
        correct,
        total,
        score: correct * 10,
      });
      window.localStorage.setItem(
        'cc:gaRunLog:v1',
        JSON.stringify([
          run('math-challenge', 4, 10, 9),
          run('tone-detective', 3, 8, 8),
          run('math-challenge', 6, 10, 2),
          run('math-challenge', 5, 10, 1),
          run('tone-detective', 6, 8, 0),
        ])
      );
      window.localStorage.setItem(
        'cc:gameDiff:v1:math-challenge',
        JSON.stringify({ level: 1, avg: 60, plays: 5 })
      );
      window.localStorage.setItem('cc:gameDiff:v1:math-challenge:best', '70');
      window.localStorage.setItem('cc:gaRecent:v1:math-challenge', JSON.stringify([40, 50, 60]));
      window.localStorage.setItem(
        'cc:gaRecap:v1:math-challenge',
        JSON.stringify({
          total: 10,
          correct: 5,
          avgMs: 3000,
          lines: ['「凑 10」错了 4 次，下局先把这一类过一遍。'],
          slowest: null,
          breakAt: null,
          weakTag: '凑 10',
        })
      );
      window.localStorage.setItem(
        'cc:gaFocusStat:v1',
        JSON.stringify([
          { gameId: 'math-challenge', tag: '凑 10', correct: 3, total: 10, at: now - 4 * DAY },
          { gameId: 'math-challenge', tag: '凑 10', correct: 5, total: 10, at: now - 3 * DAY },
          { gameId: 'math-challenge', tag: '凑 10', correct: 6, total: 10, at: now - 2 * DAY },
          { gameId: 'math-challenge', tag: '凑 10', correct: 7, total: 10, at: now - 1 * DAY },
        ])
      );
    });
    await page.goto('/growth');
    const report = page.getByTestId('weekly-report');
    await expect(report).toBeVisible();
    await expect(report).toHaveAttribute('data-runs', '3');
    await expect(page.getByTestId('weekly-report-correct')).toContainText('17/28');
    await expect(page.getByTestId('weekly-report-acc')).toContainText('61%');
    await expect(page.getByTestId('weekly-report-delta')).toContainText('比前 7 天高 22%');
    // 学科固定顺序：语文在前、数学第二
    await expect(page.getByTestId('weekly-report-subject-0')).toHaveAttribute(
      'data-subject',
      '语文'
    );
    await expect(page.getByTestId('weekly-report-subject-1')).toHaveAttribute(
      'data-subject',
      '数学'
    );
    // 薄弱卡第一条就是计算挑战（常错「凑 10」），折线画了最近 4 次
    const first = page.getByTestId('weakness-top-0');
    await expect(first).toContainText('计算挑战');
    const trend = first.getByTestId('focus-trend');
    await expect(trend).toHaveAttribute('data-count', '4');
    await expect(trend).toHaveAttribute('data-last', '70');
  });
});
