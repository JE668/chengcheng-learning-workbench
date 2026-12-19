import { test, expect } from '@playwright/test';

test.describe('家长管理流程', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });

    // 登录家长账号
    await page.goto('/login');
    await page.fill('input[name="username"]', 'parent');
    await page.fill('input[name="password"]', '12345678');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('家长看板 - 查看孩子学情', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('爸爸妈妈看板');
    await expect(page.locator('text=今日学情')).toBeVisible();
    await expect(page.locator('text=本周积分趋势')).toBeVisible();

    // 游戏乐园战绩卡（§44）：库里有没有 settled 对局取决于 e2e 共用库的历史，
    // 所以不断言具体数字，只断言「榜单或空态必居其一」—— 卡片整个消失才算回归。
    const report = page.locator('[data-testid="game-report"]');
    await expect(report).toBeVisible();
    await expect(report).toContainText('游戏乐园战绩');
    await expect(
      report.locator('[data-testid="report-row-0"], [data-testid="report-empty"]')
    ).toBeVisible();

    // 冒险地图进度卡（§48）：同样是「数字取决于共用库历史」，只断言结构 ——
    // 总进度三个数字 + 五个区各一行，缺一即回归。
    const adv = page.locator('[data-testid="adventure-report"]');
    await expect(adv).toBeVisible();
    await expect(adv).toContainText('冒险地图进度');
    await expect(adv.locator('[data-testid="adv-cleared"]')).toBeVisible();
    await expect(adv.locator('[data-testid="adv-stars"]')).toBeVisible();
    await expect(adv.locator('[data-testid="adv-rewards"]')).toBeVisible();
    await expect(adv.locator('[data-testid="adv-layer-1"]')).toBeVisible();
    await expect(adv.locator('[data-testid="adv-layer-5"]')).toBeVisible();
  });

  test('发布任务', async ({ page }) => {
    await page.goto('/tasks');

    // ⚠️ 该页面的表单**一直是展开的**（没有「新建任务」按钮来打开它），
    // 各控件也**没有 name 属性**，提交按钮文案是「发布任务」而非「创建」。
    // 旧选择器四处都对不上 —— 这个用例此前从未在 CI 里执行过。
    const form = page
      .locator('form')
      .filter({ has: page.getByRole('button', { name: '发布任务' }) });
    await form.locator('input').first().fill('背诵古诗《静夜思》');
    // 表单内有两个 select（学科 + 指派给孩子——多娃指派功能）：
    // strict 模式下裸 locator('select') 撞多元素。学科 select 的
    // 选项含「语文」，用 hasOption 精确锚定。
    await form
      .locator('select')
      .filter({ has: page.locator('option', { hasText: '语文' }) })
      .selectOption('语文');
    await form.getByRole('button', { name: '发布任务' }).click();

    // 验证任务创建成功。
    // ⚠️ e2e 共用同一个 local.db，多次运行会留下多条同名任务，
    // `text=` 严格模式因此命中多个元素而报错 —— 取第一条即可。
    await expect(page.getByText('背诵古诗《静夜思》').first()).toBeVisible();
  });

  test('审批兑换申请', async ({ page }) => {
    await page.goto('/redeem');

    // 修复空转断言：没有待审批记录时**显式 skip**（报告里可见为 skipped），
    // 而非 if 包住后静默通过 —— 后者让 CI 永远绿灯、实际什么都没测。
    const approveButtons = page.locator('button:has-text("通过"), button:has-text("批准")');
    test.skip((await approveButtons.count()) === 0, '当前没有待审批的兑换申请');

    await approveButtons.first().click();
    // 断言审批入口消失（可观测变化），而非 text=已通过（审批前就可能存在）
    await expect(approveButtons).toBeHidden({ timeout: 10000 });
  });

  test('数据导出', async ({ page }) => {
    await page.goto('/settings');

    // ⚠️ 2026-11-28：GET /api/backup 加了密码闸，前端会弹 window.prompt 输密码。
    // Playwright 默认会 dismiss 所有 dialog（导致 prompt 返回 null、fetch 不发出），
    // 所以必须在点按钮**之前**注册 handler，输入家长密码后 accept。
    page.on('dialog', (dialog) => dialog.accept('12345678'));

    // 点击导出 CSV
    const downloadPromise = page.waitForEvent('download');
    // ⚠️ 按钮实际文案是「📥 下载 CSV 学习数据」（设置页「导出学习数据」卡片），
    // 旧的 "导出 CSV" 匹配不到。
    await page.click('button:has-text("下载 CSV 学习数据")');
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });
});
