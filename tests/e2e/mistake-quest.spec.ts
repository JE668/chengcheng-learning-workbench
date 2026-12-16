import { test, expect } from '@playwright/test';

/**
 * 错题闯关（服务端权威判分版）端到端护栏。
 *
 * 用 page.route 替换 /api/mistake-quest/run|answer|finish 三个接口：纯浏览器交互测试，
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
  },
  {
    id: 9002,
    subject: '语文',
    kind: '拼音',
    prompt: 'e2e 错题：「好」的拼音？',
    answer: 'hǎo',
    wrong: 'hào',
  },
];

// 服务端只发不含 answer / wrong 的题面。
const PUBLIC = [
  {
    id: 9001,
    subject: '数学',
    kind: '口算',
    prompt: DUE[0].prompt,
    options: ['7', '6', 'hǎo', 'hào'],
    sourceModule: null,
  },
  {
    id: 9002,
    subject: '语文',
    kind: '拼音',
    prompt: DUE[1].prompt,
    options: ['hǎo', 'hào', '7', '6'],
    sourceModule: null,
  },
];

test.describe('错题闯关', () => {
  test('到期错题变闯关：服务端判定对错，交卷只带 runId 由服务端重放算分', async ({ page }) => {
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

    const answerBodies: Array<Record<string, unknown>> = [];
    let completeBody: Record<string, unknown> | null = null;

    await page.route(/\/api\/mistake-quest\/run$/, (route) =>
      route.fulfill({
        json: {
          ok: true,
          runId: 'e2e-run-1',
          gameId: 'mistake-quest',
          level: 1,
          seed: 3,
          dueTotal: DUE.length,
          questions: PUBLIC,
        },
      })
    );
    await page.route(/\/api\/mistake-quest\/answer$/, async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      answerBodies.push(body);
      const i = Number(body.index);
      const q = DUE[i];
      const option = String(body.option);
      await route.fulfill({
        json: {
          ok: true,
          index: i,
          action: option,
          correct: option === q.answer,
          answer: q.answer,
          wrong: q.wrong,
          recorded: true,
        },
      });
    });
    await page.route(/\/api\/mistake-quest\/finish$/, async (route) => {
      completeBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        json: {
          ok: true,
          runId: 'e2e-run-1',
          gameId: 'mistake-quest',
          score: 15,
          correct: 1,
          total: 2,
          gained: 15,
          balance: 100,
          message: '游戏完成，获得 15 积分！',
        },
      });
    });

    await page.goto('/study/mistake-quest?seed=3');
    await expect(page.getByText(DUE[0].prompt)).toBeVisible();
    const options = page.getByTestId('quest-options').getByRole('button');
    await expect(options).toHaveCount(4);

    await page.getByTestId('quest-options').getByRole('button', { name: '6', exact: true }).click();
    await expect(page.getByTestId('quest-feedback')).toContainText('正确答案是「7」');
    await expect.poll(() => answerBodies.length).toBe(1);
    expect(answerBodies[0]).toEqual({ runId: 'e2e-run-1', index: 0, option: '6' });

    await page.getByRole('button', { name: /下一题/ }).click();
    await expect(page.getByText(DUE[1].prompt)).toBeVisible();
    await page
      .getByTestId('quest-options')
      .getByRole('button', { name: 'hǎo', exact: true })
      .click();
    await expect(page.getByTestId('quest-feedback')).toContainText('答对啦');
    await page.getByRole('button', { name: /看看闯关成绩/ }).click();

    await expect(page.getByTestId('quest-result')).toContainText('答对 1 / 2 题');
    await expect(page.getByTestId('quest-reward')).toContainText('15 积分');
    await expect.poll(() => completeBody !== null).toBeTruthy();
    expect(completeBody).toEqual({ runId: 'e2e-run-1' });
    expect(answerBodies[1]).toEqual({ runId: 'e2e-run-1', index: 1, option: 'hǎo' });
  });
});
