import { test, expect } from '@playwright/test';

// 象棋学堂的端到端护栏：
// 1) 入口卡在乐园里，点进去是五个单元的课表；
// 2) 看课能一步步走棋、走完能记账（进度落 localStorage，刷新还在）；
// 3) 杀法题按规则判题：走对就绝杀，走错盘面不动；
// 4) 两步杀第一手逼位后黑方会自动应一手。
test.describe('象棋学堂', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    // 只清一次：用 addInitScript 的话，刷新页面也会被清掉，测不出「进度落盘」。
    await page.evaluate(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  test('基础单元有七种棋子的图鉴，点「士」直接进那一课', async ({ page }) => {
    await page.goto('/xiangqi');
    const guide = page.locator('[data-testid="xq-guide"]');
    await expect(guide).toBeVisible();
    await expect(page.locator('[data-testid^="xq-guide-"]')).toHaveCount(7);
    await page.locator('[data-testid="xq-guide-advisor"]').click();
    await expect(page.locator('[data-testid="xq-lesson"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-say"]')).toContainText('第 0 / 3 步');
    await page.locator('[data-testid="xq-next"]').click();
    await expect(page.locator('[data-testid="xq-say"]')).toContainText('斜着往上走一格');
    await page.locator('[data-testid="xq-next"]').click();
    await expect(page.locator('[data-testid="xq-drill"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-drill-prev"]')).toContainText('斜上一步到左上角');
    await expect(page.locator('[data-testid="xq-say"]')).toContainText('你来走');
  });

  test('图鉴只在基础单元出现，切到记谱就收起来', async ({ page }) => {
    await page.goto('/xiangqi');
    await expect(page.locator('[data-testid="xq-guide"]')).toBeVisible();
    await page.locator('[data-testid="xq-unit-notation"]').click();
    await expect(page.locator('[data-testid="xq-guide"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="xq-item-rook"]')).toHaveCount(0);
  });

  test('乐园里有象棋入口，点进去是学堂课表', async ({ page }) => {
    await page.goto('/games');
    const entry = page.locator('a[href="/xiangqi"]');
    await expect(entry).toBeVisible();
    await entry.click();
    await expect(page).toHaveURL(/\/xiangqi/);
    await expect(page.locator('[data-testid="xq-studio"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-unit-basics"]')).toHaveAttribute(
      'data-active',
      'true'
    );
    await expect(page.locator('[data-testid="xq-puzzle-che-bing"]')).toBeVisible();
  });

  test('看一课走完，记账后刷新还在', async ({ page }) => {
    await page.goto('/xiangqi');
    const firstLesson = page.locator('[data-testid^="xq-item-"]').first();
    const id = await firstLesson.getAttribute('data-testid');
    await firstLesson.click();
    await expect(page.locator('[data-testid="xq-lesson"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-say"]')).toContainText('第 0 /');
    await expect(page.locator('[data-testid="xq-prev"]')).toBeDisabled();
    for (let i = 0; i < 12; i++) {
      const next = page.locator('[data-testid="xq-next"]');
      if ((await next.count()) === 0) break;
      await next.click();
    }
    // 最后一步留给孩子走：演示到这一步会停下，等他自己动手（或点看答案）
    await expect(page.locator('[data-testid="xq-drill"]')).toBeVisible();
    await page.locator('[data-testid="xq-answer"]').click();
    await expect(page.locator('[data-testid="xq-takeaway"]')).toBeVisible();
    await page.locator('[data-testid="xq-done"]').click();
    await expect(page.locator('[' + 'data-testid="' + id + '"]')).toHaveAttribute(
      'data-done',
      'true'
    );
    // 看答案学会的不算亲手
    await expect(page.locator('[' + 'data-testid="' + id + '"]')).toHaveAttribute(
      'data-hand',
      'false'
    );
    await expect(page.locator('[data-testid="xq-hands"]')).toContainText('亲手 0');
    await page.reload();
    await expect(page.locator('[' + 'data-testid="' + id + '"]')).toHaveAttribute(
      'data-done',
      'true'
    );
    await expect(page.getByText('1 /')).toBeVisible();
  });

  test('最后一步亲手走：点错只提醒，点对了才给要诀', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-item-rook"]').click();
    await expect(page.locator('[data-testid="xq-lesson"]')).toBeVisible();
    await page.locator('[data-testid="xq-next"]').click();
    await expect(page.locator('[data-testid="xq-drill"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-next"]')).toHaveCount(0);

    // 点错一格：盘面不动，只提醒
    await page.locator('[data-testid="xq-cell-5-1"]').click();
    await expect(page.locator('[data-testid="xq-cell-2-1"]')).toHaveAttribute(
      'data-target',
      'true'
    );
    await page.locator('[data-testid="xq-cell-9-1"]').click();
    await expect(page.locator('[data-testid="xq-drill-tip"]')).toContainText('这步不对');
    await expect(page.locator('[data-testid="xq-cell-5-1"]')).toHaveAttribute('data-piece', 'redR');

    // 走对：车竖着上三格
    await page.locator('[data-testid="xq-cell-5-1"]').click();
    await page.locator('[data-testid="xq-cell-2-1"]').click();
    await expect(page.locator('[data-testid="xq-hand"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-takeaway"]')).toContainText('车 = 横竖直线');
    await page.locator('[data-testid="xq-done"]').click();
    await expect(page.locator('[data-testid="xq-item-rook"]')).toHaveAttribute('data-done', 'true');
    await expect(page.locator('[data-testid="xq-item-rook"]')).toHaveAttribute('data-hand', 'true');
    await expect(page.locator('[data-testid="xq-item-rook"]')).toContainText('亲手');
    await expect(page.locator('[data-testid="xq-hands"]')).toContainText('亲手 1');
  });

  test('一步杀：点车看到绿点，点中路就绝杀', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-puzzle-che-bing"]').click();
    await expect(page.locator('[data-testid="xq-puzzle"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-tip"]')).toHaveAttribute('data-won', 'false');
    await page.locator('[data-testid="xq-cell-2-0"]').click();
    await expect(page.locator('[data-testid="xq-cell-2-0"]')).toHaveAttribute(
      'data-selected',
      'true'
    );
    await expect(page.locator('[data-testid="xq-cell-2-4"]')).toHaveAttribute(
      'data-target',
      'true'
    );
    await page.locator('[data-testid="xq-cell-2-4"]').click();
    await expect(page.locator('[data-testid="xq-tip"]')).toHaveAttribute('data-won', 'true');
    await expect(page.locator('[data-testid="xq-tip"]')).toContainText('绝杀');
    await expect(page.locator('[data-testid="xq-moves"]')).toContainText('车九平五');
  });

  test('乱走一手：盘面不动，提示说清原因', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-puzzle-che-bing"]').click();
    await page.locator('[data-testid="xq-cell-2-0"]').click();
    await page.locator('[data-testid="xq-cell-2-1"]').click();
    await expect(page.locator('[data-testid="xq-tip"]')).toHaveAttribute('data-won', 'false');
    await expect(page.locator('[data-testid="xq-cell-2-1"]')).toHaveAttribute('data-piece', 'none');
    await expect(page.locator('[data-testid="xq-tries"]')).toContainText('试了 1 手');
  });

  test('两步杀：第一手逼位后黑方自动应一手', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-puzzle-shuang-che"]').click();
    await page.locator('[data-testid="xq-cell-2-0"]').click();
    await page.locator('[data-testid="xq-cell-2-4"]').click();
    await expect(page.locator('[data-testid="xq-tip"]')).toHaveAttribute('data-won', 'false');
    await expect(page.locator('[data-testid="xq-tip"]')).toContainText('黑方');
    const moves = page.locator('[data-testid="xq-moves"]');
    await expect(moves).toContainText('车九平五');
    await expect(moves).toContainText('将');
  });

  test('新题看答案会带出分支讲解', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-puzzle-bing-men"]').click();
    await page.locator('[data-testid="xq-answer"]').click();
    await expect(page.locator('[data-testid="xq-answer-text"]')).toContainText('兵七平六');
    await expect(page.locator('[data-testid="xq-branches"]')).toBeVisible();
    await expect(page.locator('[data-testid="xq-branch-0"]')).toContainText('车四进一');
  });

  test('残局：帅封中路车下去将死，赢下记成亲手', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-endgame-card-endgame-rook"]').click();
    await expect(page.locator('[data-testid="xq-eg-moves"]')).toHaveAttribute('data-moves', '0');
    await expect(page.locator('[data-testid="xq-eg-goal"]')).toContainText('8');
    await page.locator('[data-testid="xq-cell-9-5"]').click();
    await page.locator('[data-testid="xq-cell-9-4"]').click();
    await expect(page.locator('[data-testid="xq-eg-moves"]')).toHaveAttribute('data-moves', '1');
    await expect(page.locator('[data-testid="xq-eg-tip"]')).toContainText('萌可应');
    await page.locator('[data-testid="xq-cell-9-0"]').click();
    await page.locator('[data-testid="xq-cell-9-3"]').click();
    await expect(page.locator('[data-testid="xq-eg-win"]')).toContainText('将死');
    await page.locator('[data-testid="xq-eg-back"]').click();
    await expect(page.locator('[data-testid="xq-endgame-card-endgame-rook"]')).toHaveAttribute(
      'data-done',
      'true'
    );
    await expect(page.locator('[data-testid="xq-endgame-card-endgame-rook"]')).toHaveAttribute(
      'data-hand',
      'true'
    );
    await expect(page.locator('[data-testid="xq-hands"]')).toContainText('亲手 1');
  });

  test('残局：点过提示再赢只算学会，不记亲手', async ({ page }) => {
    await page.goto('/xiangqi');
    await page.locator('[data-testid="xq-endgame-card-endgame-rook"]').click();
    await page.locator('[data-testid="xq-eg-hint"]').click();
    await expect(page.locator('[data-testid="xq-eg-tip"]')).toContainText('帅站在五路');
    await page.locator('[data-testid="xq-cell-9-4"]').click();
    await page.locator('[data-testid="xq-cell-9-0"]').click();
    await page.locator('[data-testid="xq-cell-9-3"]').click();
    await expect(page.locator('[data-testid="xq-eg-win"]')).toContainText('点过提示');
    await page.locator('[data-testid="xq-eg-back"]').click();
    await expect(page.locator('[data-testid="xq-endgame-card-endgame-rook"]')).toHaveAttribute(
      'data-done',
      'true'
    );
    await expect(page.locator('[data-testid="xq-endgame-card-endgame-rook"]')).toHaveAttribute(
      'data-hand',
      'false'
    );
  });
});
