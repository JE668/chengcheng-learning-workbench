import { test, expect } from '@playwright/test';

/**
 * 错题闯关（2026-12-16）端到端护栏。
 *
 * 用 page.route 替换 /api/mistakes 的到期列表与两个写接口：这是纯浏览器交互测试，
 * 不改 .e2e-db —— offline-sync.spec.ts 断言「今天有 1 个要复习」，共享库上如果这里
 * 真的复习掉一条，会把那条用例的计数打乱。
 */
const DUE = [
  {
    id: 9001,
    subject: '数学',
    kind: '口算',
    prompt: 'e2e 错题：3 + 4 = ?',
    answer: '7',
    wrong: '6',
    source_module: null,
  },
  {
    id: 9002,
    subject: '语文',
    kind: '拼音',
    prompt: 'e2e 错题：「好」的拼音？',
    answer: 'hǎo',
    wrong: 'hào',
    source_module: null,
  },
];

test.describe('错题闯关', () => {
  test('到期错题变闯关：答错立刻揭示答案，通关上报积分', async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {}
    });

    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);

    const reviewBodies: Array<Record<string, unknown>> = [];
    let completeBody: Record<string, unknown> | null = null;

    await page.route(/\/api\/mistakes$/, (route) =>
      route.fulfill({ json: { due: DUE, total: DUE.length } })
    );
    await page.route(/\/api\/mistakes\/review$/, async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      reviewBodies.push(body);
      await route.fulfill({ json: { ok: true } });
    });
    await page.route(/\/api\/tasks\/game-complete$/, async (route) => {
      completeBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ json: { ok: true, gained: 20, message: '游戏完成，获得 20 积分！' } });
    });

    await page.goto('/study/mistake-quest?seed=3');
    await expect(page.getByText(DUE[0].prompt)).toBeVisible();
    const options = page.getByTestId('quest-options').getByRole('button');
    await expect(options).toHaveCount(4);

    await page.getByTestId('quest-options').getByRole('button', { name: '6', exact: true }).click();
    await expect(page.getByTestId('quest-feedback')).toContainText('正确答案是「7」');
    await expect.poll(() => reviewBodies.length).toBe(1);
    expect(reviewBodies[0]).toMatchObject({ id: 9001, correct: false, errorType: 'concept' });

    await page.getByRole('button', { name: /下一题/ }).click();
    await expect(page.getByText(DUE[1].prompt)).toBeVisible();
    await page
      .getByTestId('quest-options')
      .getByRole('button', { name: 'hǎo', exact: true })
      .click();
    await page.getByRole('button', { name: /看看闯关成绩/ }).click();

    await expect(page.getByTestId('quest-result')).toContainText('答对 1 / 2 题');
    await expect(page.getByTestId('quest-reward')).toContainText('20 积分');
    await expect.poll(() => completeBody !== null).toBeTruthy();
    expect(completeBody).toMatchObject({ gameId: 'mistake-quest' });
  });
});
