import { test, expect } from '@playwright/test';

/**
 * 「修改孩子密码」的单独用例 —— 唯一的**破坏性** e2e。
 *
 * ## 为什么要从 parent.spec.ts 拆出来
 *
 * 这个用例会真的把 cara 的密码改成 newpass123，几秒后再改回 0000。
 * 本地 e2e 是 `fullyParallel: true` + 多 worker，同一份 .e2e-db/local.db：
 * 在那几秒窗口里，别的 worker 用 cara/0000 登录一定失败，
 * 表现是随机的「用户名或密码错误 + 停在 /login」—— 换个 spec 红、重跑又绿。
 *
 * 修法不是加重试（重试只是把窗口撞运气），而是**让它在时间上隔离**：
 * playwright.config.ts 里 `chromium-destructive` 项目 `dependencies: ['chromium']`，
 * 整个 chromium 项目跑完之后它才开始；其它浏览器项目 testIgnore 掉本文件。
 * CI 的 e2e 步骤显式带上 `--project=chromium-destructive`（见 .github/workflows/ci.yml）。
 */
test.describe('家长管理流程 · 破坏性用例', () => {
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

  test('修改孩子密码', async ({ page }) => {
    // ⚠️ 这个用例会**真的改掉孩子的密码**，而 e2e 全程共用同一个 local.db。
    // 一旦留下副作用，后续所有以 cara/0000 登录的用例（learning.spec 的
    // beforeEach 就是）会集体失败 —— 且表现为「一堆无关用例红」，极难定位。
    // 因此这里必须自己把密码改回去（finally 保证失败时也还原）。
    //
    // ⚠️ 还原必须走 **API**，不能走 UI：原先的 finally 又点了一次设置页表单，
    // 只要此时页面状态不对（前一步断言超时、导航中断等），还原就会一起失败，
    // 毒数据留在库里。实测已发生过一次：连续两轮 e2e 之后 cara/0000 全部 401，
    // 一轮里 11 个看似无关的用例集体变红。
    // 这里改用 page.request —— 复用同一 context 的登录态，不依赖页面能否渲染。
    const CARD = '[data-testid="child-password-card"]';
    const ORIGINAL_PW = '0000';
    const CHILD_USERNAME = 'cara';

    /** 直接打接口还原，并**断言真的还原成功**：失败要立刻可见，不能留给后面的用例当谜题。 */
    const restoreViaApi = async () => {
      const res = await page.request.post('/api/child/password', {
        data: { childUsername: CHILD_USERNAME, newPassword: ORIGINAL_PW },
      });
      expect(
        res.ok(),
        `还原 cara 密码失败（HTTP ${res.status()}）—— 后续所有 cara 登录用例都会红`
      ).toBeTruthy();
      // 二次确认：用还原后的密码真的能登录（防止「接口说 ok 但没生效」）
      const login = await page.request.post('/api/auth/login', {
        data: { username: CHILD_USERNAME, password: ORIGINAL_PW },
      });
      expect(login.ok(), '还原后仍无法用原密码登录，数据库已中毒').toBeTruthy();
    };

    const setChildPassword = async (pw: string) => {
      await page.goto('/settings');
      const card = page.locator(CARD).filter({ hasText: '修改孩子密码' });
      await card.locator('input[type="password"]').fill(pw);
      await card.getByRole('button', { name: '保存修改' }).click();
    };

    try {
      await setChildPassword('newpass123');
      // ⚠️ 家长端设置页**没有**「修改自己的密码」表单，也不存在 currentPassword /
      // newPassword / confirmPassword 这些带 name 的输入框 —— 旧用例断言的 UI 从未存在过。
      // 页面上真实存在的是「修改**孩子**密码」（只填新密码，≥4 位）。
      // 成功路径显示「孩子密码已更新」（handler 不清空输入框，断言清空会假失败）。
      const card = page.locator(CARD).filter({ hasText: '修改孩子密码' });
      await expect(card.getByText('孩子密码已更新')).toBeVisible({ timeout: 10000 });
    } finally {
      await restoreViaApi();
    }
  });
});
