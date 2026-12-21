import { test, expect } from '@playwright/test';

test.describe('离线同步', () => {
  test('离线复习先重做再揭示，联网后重放并保留错误原因', async ({ page, isMobile }) => {
    // 这条用例依赖 global-setup 插入的唯一一行种子错题；它被复习一次后 next_review 会推到明天。
    // 本地同时跑 chromium 与 Mobile Chrome 两个 project 时，先跑完的那个会把种子消费掉，
    // 后跑的那个连「要复习」都看不到。CI 只跑 chromium，这里也在手机 project 跳过。
    test.skip(isMobile, 'e2e 离线种子只有一行，两个 project 并行会互抢；CI 只跑 chromium');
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

    await page.goto('/study');
    await expect(page.getByText('我的复习本')).toBeVisible();
    // 只断言「有题要复习」：本地全量并行跑时别的用例会给 cara 添到期错题，写死 1 会误报；
    // 种子题本身是否到期由下一行 /study/review 里能看到 e2e-offline-seed-prompt 证明。
    await expect(page.getByText(/今天有 \d+ 个要复习/)).toBeVisible();
    await page.goto('/study/review');
    await expect(page.getByText('e2e-offline-seed-prompt')).toBeVisible();

    await page.context().setOffline(true);
    await expect(page.getByText('离线模式')).toBeVisible();

    // 种子题的上次错误答案 A 会作为干扰项渲染；故意选错后揭示，
    // 再补选错误原因，确保 offline 重放能验证结构化 errorType。
    await page.getByRole('button', { name: 'A', exact: true }).click();
    await page.getByRole('button', { name: /揭示正确答案/ }).click();
    await expect(page.getByText('正确答案：B')).toBeVisible();

    const picker = page.getByTestId('error-type-picker');
    await expect(picker).toBeVisible();
    await picker.getByRole('button', { name: '审题错误' }).click();

    await expect(page.getByText('e2e-offline-seed-prompt')).toBeHidden();

    const reviewBodies: Array<Record<string, unknown>> = [];
    page.on('request', (req) => {
      if (!req.url().includes('/api/mistakes/review')) return;
      const body = req.postDataJSON();
      if (body && typeof body === 'object') reviewBodies.push(body);
    });

    await page.context().setOffline(false);
    await expect
      .poll(() => reviewBodies.some((body) => body.errorType === 'reading'), {
        timeout: 15000,
      })
      .toBeTruthy();

    await page.reload();
    await expect(page.getByText('e2e-offline-seed-prompt')).toBeHidden();
  });
});
