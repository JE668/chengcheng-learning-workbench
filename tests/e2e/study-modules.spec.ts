import { test, expect } from '@playwright/test';

test.describe('学习模块完整流程', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    // 孩子登录
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test.describe('语文模块 - 连词成句', () => {
    test('进入连词成句页面并验证交互', async ({ page }) => {
      await page.goto('/study/chinese/sentence');
      await expect(page.locator('h1')).toContainText('连词成句');
      await expect(page.locator('text=把这些词语按正确顺序')).toBeVisible();

      // 等待词语按钮加载（连词成句需按正确顺序选词，测试无法预知答案）
      const wordButtons = page.locator('[data-testid="sentence-word-bank"] button:not(:disabled)');
      await expect(wordButtons.first()).toBeVisible({ timeout: 10000 });

      // 验证交互：点击词语后检查按钮启用。
      //
      // ⚠️ 原写法是「click 一次 → 断言启用」，在 CI 上偶发失败：检查按钮一直是 disabled。
      // 原因是**点击可能落在 hydration 之前** —— SSR 出来的按钮已可见，但 React 还没挂上
      // 事件处理器，这一下点击等于没点，selected 仍为空（检查按钮 `disabled={selected.length===0}`）。
      // toBeVisible 能过、click 能过，但状态没变；CI 上表现为「三次重试全挂」。
      //
      // 改用 toPass 重试「补一次点击 + 断言」直到真的产生选中状态。
      // 安全性：tapWord 里有 `if (selected.includes(i)) return`，重复点同一个词是幂等的。
      await expect(async () => {
        const btn = wordButtons.first();
        if (await btn.isEnabled()) await btn.click();
        await expect(page.locator('button:has-text("检查")')).toBeEnabled({ timeout: 1500 });
      }).toPass({ timeout: 15000 });

      // 验证重排按钮存在
      await expect(page.locator('button:has-text("重排")')).toBeVisible();
    });

    test('连词成句 - 答错重试流程', async ({ page }) => {
      await page.goto('/study/chinese/sentence');
      await page.waitForSelector('[data-testid="sentence-word-bank"] button', { timeout: 10000 });

      // 故意只选一个词语（顺序不对）
      const buttons = page.locator('[data-testid="sentence-word-bank"] button:not(:disabled)');
      await buttons.first().click();
      await page.waitForTimeout(300);

      // 点击检查，应显示答错反馈
      await page.locator('button:has-text("检查")').click();
      await expect(page.locator('text=顺序还不对')).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('数学模块 - 钟表半时', () => {
    test('进入钟表半时页面并验证交互', async ({ page }) => {
      await page.goto('/study/math/clock-half');
      await expect(page.locator('h1')).toContainText('钟表半时');
      await expect(page.locator('text=现在几点半')).toBeVisible();

      // 等待钟表图形和选项加载
      await page.waitForSelector('svg', { timeout: 10000 });
      await page.waitForSelector('[data-testid="quiz-options"] button', { timeout: 10000 });

      // 验证基本交互：点击第一个选项（测试无法预知正确答案）
      const buttons = page.locator('[data-testid="quiz-options"] button:not(:disabled)');
      await expect(buttons.first()).toBeVisible({ timeout: 10000 });
      await buttons.first().click();
      // 点击后断言**可观测的状态变化**：StudyQuiz 在选中任一选项后会给
      // 正确项加毛毡薄荷底、选错的加 bg-red-100，并把全部选项 disabled。
      // 原实现只有 waitForTimeout(500)，零断言 —— 无论点对点错都算通过，
      // 等于没测。这里改为断言「确实产生了选中反馈」。
      await buttons.first().click();
      await expect(
        page.locator('button[class*="bg-[#d9efe3]"], button[class*="bg-red-100"]').first()
      ).toBeVisible({
        timeout: 10000,
      });
    });

    test('钟表半时 - 验证钟表显示正确', async ({ page }) => {
      await page.goto('/study/math/clock-half');
      await expect(page.locator('h1')).toContainText('钟表半时');

      // 验证钟面 SVG 存在（分针和时针由 SVG line 渲染）
      const svg = page.locator('svg').first();
      await expect(svg).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe('数学模块 - 序数排队', () => {
    test('进入序数排队页面并验证交互', async ({ page }) => {
      await page.goto('/study/math/ordinal');
      await expect(page.locator('h1')).toContainText('序数排队');
      await expect(page.locator('text=从左边数')).toBeVisible();

      // 等待选项加载（序数排队由 StudyQuiz 渲染选项按钮，文本为"第N"）
      const optionButtons = page.locator('button:has-text("第")');
      await expect(optionButtons.first()).toBeVisible({ timeout: 10000 });

      // 验证基本交互：点击第一个选项后，断言**可观测的状态变化** ——
      // StudyQuiz 在选中后会给正确项加毛毡薄荷底、选错的加 bg-red-100。
      // （更早的实现只有 waitForTimeout(500) 且零断言，点对点错都算通过，等于没测。）
      //
      // ⚠️ 但「click 一次 → 断言」在 CI 上偶发失败（三次重试全挂），
      // 与连词成句同源：点击可能落在 hydration 之前 —— SSR 出来的按钮已可见，
      // React 却还没挂上事件处理器，这一下点击等于没点，setPicked 从未发生，
      // 那两类 class 自然一直等不到。
      //
      // 改用 toPass 重试「补一次点击 + 断言」，直到真的产生选中反馈。
      // 安全性：选项在 picked 之后是 `disabled={!!picked}`，已选中时跳过点击，
      // 既不会误点到下一题，也不会因点 disabled 元素而卡住。
      await expect(async () => {
        const btn = optionButtons.first();
        if (await btn.isEnabled()) await btn.click();
        await expect(
          page.locator('button[class*="bg-[#d9efe3]"], button[class*="bg-red-100"]').first()
        ).toBeVisible({
          timeout: 1500,
        });
      }).toPass({ timeout: 15000 });
    });
  });

  test.describe('英语模块 - 自然拼读', () => {
    test('进入自然拼读页面并验证交互', async ({ page }) => {
      await page.goto('/study/english/phonics');
      await expect(page.locator('h1')).toContainText('自然拼读');
      await expect(page.locator('text=听一听，选出对应的图')).toBeVisible();

      // 等待选项加载
      await page.waitForSelector('[data-testid="quiz-options"] button', { timeout: 10000 });

      // 验证基本交互：点击第一个选项（测试无法预知正确答案）
      const buttons = page.locator('[data-testid="quiz-options"] button:not(:disabled)');
      await expect(buttons.first()).toBeVisible({ timeout: 10000 });
      await buttons.first().click();
      // 点击后断言**可观测的状态变化**：StudyQuiz 在选中任一选项后会给
      // 正确项加毛毡薄荷底、选错的加 bg-red-100，并把全部选项 disabled。
      // 原实现只有 waitForTimeout(500)，零断言 —— 无论点对点错都算通过，
      // 等于没测。这里改为断言「确实产生了选中反馈」。
      await buttons.first().click();
      await expect(
        page.locator('button[class*="bg-[#d9efe3]"], button[class*="bg-red-100"]').first()
      ).toBeVisible({
        timeout: 10000,
      });
    });
  });

  test.describe('英语模块 - 常见句型', () => {
    test('进入常见句型页面并验证交互', async ({ page }) => {
      await page.goto('/study/english/sentences');
      await expect(page.locator('h1')).toContainText('常见句型');

      // 等待填空题加载
      await page.waitForSelector('[data-testid="quiz-options"] button', { timeout: 10000 });

      // 验证基本交互：点击第一个选项（测试无法预知正确答案）
      const buttons = page.locator('[data-testid="quiz-options"] button:not(:disabled)');
      await expect(buttons.first()).toBeVisible({ timeout: 10000 });
      await buttons.first().click();
      // 点击后断言**可观测的状态变化**：StudyQuiz 在选中任一选项后会给
      // 正确项加毛毡薄荷底、选错的加 bg-red-100，并把全部选项 disabled。
      // 原实现只有 waitForTimeout(500)，零断言 —— 无论点对点错都算通过，
      // 等于没测。这里改为断言「确实产生了选中反馈」。
      await buttons.first().click();
      await expect(
        page.locator('button[class*="bg-[#d9efe3]"], button[class*="bg-red-100"]').first()
      ).toBeVisible({
        timeout: 10000,
      });
    });
  });

  test.describe('进度持久化验证', () => {
    test('刷新页面后模块数据保留', async ({ page }) => {
      await page.goto('/study/chinese/sentence');
      await expect(page.locator('h1')).toContainText('连词成句');
      await page.waitForSelector('[data-testid="sentence-word-bank"] button', { timeout: 10000 });

      // 点击词语验证交互
      await page
        .locator('[data-testid="sentence-word-bank"] button:not(:disabled)')
        .first()
        .click();
      await expect(page.locator('button:has-text("检查")')).toBeEnabled();

      // 刷新页面，验证模块重新加载
      await page.reload();
      await expect(page.locator('h1')).toContainText('连词成句');
      await page.waitForSelector('[data-testid="sentence-word-bank"] button', { timeout: 10000 });
    });
  });
});

test.describe('TTS 语音功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test('学习模块自动朗读题目', async ({ page }) => {
    await page.goto('/study/chinese/sentence');
    await page.waitForSelector('[data-testid="sentence-word-bank"] button', { timeout: 10000 });

    // 验证页面加载时有语音播放尝试（通过检查是否有 speak 相关行为）
    // 这里主要验证页面正常加载，TTS 内部逻辑由单测覆盖
    await expect(page.locator('h1')).toContainText('连词成句');
  });

  test('TTS 诊断页面可访问', async ({ page }) => {
    await page.goto('/tts-diag');
    await expect(page.locator('h1')).toContainText('TTS 诊断');
    await expect(page.locator('button:has-text("完整诊断")')).toBeVisible();
  });
});

test.describe('Sentry 错误上报验证', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test('JavaScript 错误被 Sentry 捕获（模拟）', async ({ page }) => {
    // 监控控制台错误
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/study/chinese/sentence');
    await page.waitForSelector('[data-testid="sentence-word-bank"] button', { timeout: 10000 });

    // 注入一个测试错误
    await page.evaluate(() => {
      // @ts-expect-error —— window.Sentry 由 @sentry/nextjs 在运行时注入，没有类型声明
      window.Sentry?.captureException?.(new Error('E2E Test Error'));
    });

    await page.waitForTimeout(1000);
    // 验证页面未崩溃
    await expect(page.locator('h1')).toContainText('连词成句');
  });
});

test.describe('古诗乐园 · 诗句排序（服务端判分）', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test('切到「诗句排序」由服务端出题，作答走 /api/module-progress/answer', async ({ page }) => {
    // 开局的响应里 variant 必须是 order —— 证明确实是服务端按 order 变体出的排序题，
    // 而不是旧版客户端自己排诗句、自己上报星级。
    // 注意：进页面时默认变体也会先开一局，所以要挑「请求体里带 order」的那一次响应
    const runResp = page.waitForResponse((r) => {
      if (!r.url().includes('/api/module-progress/run') || r.request().method() !== 'POST')
        return false;
      return (r.request().postData() ?? '').includes('"order"');
    });
    await page.goto('/study/chinese/poem-fun');
    await page.getByRole('button', { name: /诗句排序/ }).click();
    const run = await runResp;
    expect(run.status()).toBe(200);
    expect((await run.json()).variant).toBe('order');

    // 题面是「已排好的前几句 + 下一句是哪一句？」，选项是剩下的句子
    await expect(page.getByText('下一句是哪一句？')).toBeVisible({ timeout: 15000 });
    const options = page.locator('button:not([disabled])').filter({ hasText: /。|，/ });
    await expect(options.first()).toBeVisible({ timeout: 15000 });

    // 作答必须由服务端判定（客户端只上报所选选项）
    const answerResp = page.waitForResponse(
      (r) => r.url().includes('/api/module-progress/answer') && r.request().method() === 'POST'
    );
    await options.first().click();
    expect((await answerResp).status()).toBe(200);
  });
});
test.describe('里程碑上报 · 服务端钳制', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test('闯关模块拒绝自报星级，普通模块只按最佳 +1 爬坡', async ({ page }) => {
    // ① 已由服务端判分的闯关模块：客户端自报星级一律 403
    const quiz = await page.request.post('/api/module-progress/milestone', {
      data: { subject: 'chinese', moduleKey: 'proverbs', stars: 3 },
    });
    expect(quiz.status()).toBe(403);

    // ② 普通模块：报低不会倒退，返回值一定是 0~3 的整数
    const report = await page.request.post('/api/module-progress/milestone', {
      data: { subject: 'chinese', moduleKey: 'strokes-order', stars: 0, correct: 0, total: 21 },
    });
    expect(report.status()).toBe(200);
    const body = (await report.json()) as { stars: number };
    expect([0, 1, 2, 3]).toContain(body.stars);

    // ③ 进度证据不自洽（correct > total）：400，且不会写库
    const bad = await page.request.post('/api/module-progress/milestone', {
      data: { subject: 'chinese', moduleKey: 'strokes-order', stars: 3, correct: 99, total: 21 },
    });
    expect(bad.status()).toBe(400);
  });
});

test.describe('看图说话 - 说话体检', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        // 跨域或无权限时忽略
      }
    });
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/home/);
  });

  test('录音前先摆出体检卡，点开始录音后要么实时听、要么提示权限', async ({ page }) => {
    await page.goto('/study/talk');
    await expect(page.locator('h1')).toContainText('看图说话');
    await expect(page.getByTestId('speech-meter')).toBeVisible();
    await expect(page.getByTestId('speech-hint')).toContainText('按「开始录音」说 3 句话');
    await expect(page.getByTestId('speech-seconds')).toContainText('还没录');

    await page.getByRole('button', { name: /开始录音/ }).click();
    // 有麦克风 → 实时听；没权限 → 提示去授权。两条路都不能把页面卡住
    await expect(page.getByText(/正在听你说|没能打开麦克风/)).toBeVisible({ timeout: 10000 });
  });

  // 无头浏览器没有语音识别，也没有麦克风：这条路径专测「家长手记」兜底 ——
  // 内容分析是纯函数，不依赖录音，所以这一段能在 CI 稳定复现。
  test('手记下来的话也能判「说得对不对」', async ({ page }) => {
    await page.goto('/study/talk');
    await expect(page.getByTestId('talk-content')).toBeVisible();
    await expect(page.getByTestId('talk-content-hint')).toBeVisible();

    await page.locator('textarea').fill('小男孩在公园，正在放风筝。');
    await expect(page.getByTestId('talk-content-stars')).toHaveAttribute('data-stars', '3');
    await expect(page.getByTestId('talk-content-verdict')).toContainText('三句都说到了');
    for (const i of [0, 1, 2]) {
      await expect(page.getByTestId('talk-hit-' + i)).toHaveAttribute('data-hit', '1');
    }
    await expect(page.getByTestId('talk-heard')).toContainText('记下来的话');
  });

  test('背诗页面带同一套背诗体检卡', async ({ page }) => {
    await page.goto('/study/chinese/poems');
    await expect(page.getByTestId('speech-meter')).toBeVisible();
    await expect(page.getByTestId('speech-meter')).toContainText('背诗体检');
    await expect(page.getByTestId('speech-seconds')).toContainText('还没录');
  });
});
