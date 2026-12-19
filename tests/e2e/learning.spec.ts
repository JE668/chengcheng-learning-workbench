import { test, expect } from '@playwright/test';

test.describe('学习核心流程', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });

    // 登录孩子账号
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  test('今日一练 - 进入并开始练习', async ({ page }) => {
    await page.goto('/home');

    // 首页入口同时受「今日是否已完成」状态影响，文案会变化；按目标路由定位，
    // 不把测试绑在某一句展示文案上。
    const practiceEntry = page.locator('main a[href="/daily-practice"]').first();
    await expect(practiceEntry).toBeVisible();
    await practiceEntry.click();
    await expect(page).toHaveURL(/\/daily-practice/);

    // 验证答题界面加载完成。
    // ⚠️ 该页是纯客户端渲染：三科名（语文/数学/英语）不在首屏 HTML 里，
    // 且不同日期随机出题时不保证三种都出现，所以断言它们会假失败。
    // 同文件下方的「完整学习流程」用例已给出正确口径：用「攻略」按钮判断加载完成。
    await expect(page.getByText('攻略')).toBeVisible();
  });

  test('学习模块 - 进入拼音模块', async ({ page }) => {
    // ⚠️ 拼音模块挂在**语文**学科页下（/study/chinese 的模块列表里），
    // /study 顶层只有学科入口，没有「拼音」入口 —— 旧路径 /study/pinyin 已不存在。
    await page.goto('/study/chinese');

    await page.click('a:has-text("拼音乐园")');
    await expect(page).toHaveURL(/\/study\/chinese\/pinyin/);

    // 验证模块已加载。
    // ⚠️ 声母/韵母并不是页面上的常驻文案（它们是练习题目里的动态内容，
    // 且该模块经 next/dynamic 懒加载，首屏只会先显示「模块加载中…」）。
    // 用模块标题判断加载完成，更稳定。
    await expect(page.getByText('拼音乐园')).toBeVisible();
  });

  test('游戏中心 - 进入凑十法游戏', async ({ page }) => {
    await page.goto('/games');

    // ⚠️ 该游戏在 moko.ts 里的 title 是「十格阵魔法屋」，只有 level tag 提到凑十法；
    // 旧的 page.click('text=凑十法') 匹配到的是描述文案而非可点击标题，点不动。
    const gameEntry = page.locator('main a[href="/games/make-ten"]');
    await expect(gameEntry).toBeVisible();
    await gameEntry.click();
    await expect(page).toHaveURL(/\/games\/make-ten/);

    // 验证游戏界面：外壳是街机舞台，入口是「开始游戏」实体按钮
    await expect(page.getByRole('button', { name: /开始游戏/ })).toBeVisible();
  });

  test('萌可城堡 - 查看城堡', async ({ page }) => {
    await page.goto('/castle');

    // 标题是 h1（PageHeader），不要用 text= 匹配导航项：手机视口下导航
    // 只留图标，标签在 .hidden.md:inline 里，text 定位器会命中不可见节点。
    await expect(page.getByRole('heading', { name: /萌可城堡/ })).toBeVisible();
    await expect(page.locator('text=繁荣度')).toBeVisible();
  });

  test('成长记录 - 查看打卡日历', async ({ page }) => {
    await page.goto('/record');

    await expect(page.getByRole('heading', { name: /学习记录/ })).toBeVisible();
    // 日历应该可见。
    // ⚠️ CheckinCalendar 渲染的是 .grid.grid-cols-7（组件里既没有 role="grid"，
    // 也没有 .calendar 类名），旧选择器匹配不到任何元素。
    await expect(page.getByRole('heading', { name: /打卡日历/ })).toBeVisible();
    // 日历根节点带 data-testid（.grid.grid-cols-7 既有表头也有每周一行，
    // first() 命中的是表头，选不到日历本体）。
    const calendar = page.getByTestId('checkin-calendar');
    await expect(calendar).toBeVisible();
    await expect(calendar.locator('.grid.grid-cols-7').first()).toBeVisible();
  });

  test('完整学习流程：今日一练 -> 学习 -> 游戏 -> 城堡收获', async ({ page }) => {
    // 1. 今日一练（答题界面无 h1，用攻略按钮验证加载完成）
    await page.goto('/daily-practice');
    await expect(page.getByText('攻略')).toBeVisible();

    // 2. 学习模块
    await page.goto('/study');
    await page.click('text=识字');
    await expect(page).toHaveURL(/\/study\/chinese/);

    // 3. 游戏
    await page.goto('/games');
    const gameEntry = page.locator('main a[href="/games/pinyin-eliminate"]');
    await expect(gameEntry).toBeVisible();
    await gameEntry.click();
    await expect(page).toHaveURL(/\/games\/pinyin-eliminate/);

    // 4. 城堡
    await page.goto('/castle');
    // 标题是 h1（PageHeader），不要用 text= 匹配导航项：手机视口下导航
    // 只留图标，标签在 .hidden.md:inline 里，text 定位器会命中不可见节点。
    await expect(page.getByRole('heading', { name: /萌可城堡/ })).toBeVisible();
  });
});
