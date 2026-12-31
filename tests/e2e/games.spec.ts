import { test, expect, type Page } from '@playwright/test';

// 游戏改版（数字传送带 / 翻牌记忆）的端到端护栏：
// 单测只能验证组件内部状态，真实浏览器里还要确认舞台渲染、首帧确定性、
// 以及「点一下就有反馈」这条 GA 核心体验确实成立。
test.describe('小游戏 - 街机机制', () => {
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
    await expect(page).toHaveURL(/\/home/);
  });

  test('计算挑战 - 数字传送带可以接箱子凑数', async ({ page }) => {
    await page.goto('/games/math-challenge?seed=5');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const crates = page.locator('[data-testid="crate"]');
    await expect(crates).toHaveCount(6);
    await expect(page.getByText(/^凑出$/)).toBeVisible();
    await expect(page.getByText(/车厢里 0 \//)).toBeVisible();

    await crates.first().click();
    await expect(page.getByText(/车厢里 [1-9]\d* \//)).toBeVisible();
  });

  test('识字配对 - 翻牌记忆开局扣着、翻开见字', async ({ page }) => {
    await page.goto('/games/character-match?seed=5');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const cards = page.locator('[data-testid="card"]');
    await expect(cards).toHaveCount(12);
    await expect(page.getByText(/配对 0\/6/)).toBeVisible();

    await cards.first().click();
    await expect(cards.first()).toHaveAttribute('data-open', '1');
  });

  test('声音记忆 - 四只萌可鼓，敲一只记一只，敲错能退回去', async ({ page }) => {
    await page.goto('/games/sound-memory?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const pads = page.locator('[data-testid^="drum-pad-"]');
    await expect(pads).toHaveCount(4);
    await expect(page.getByTestId('drum-input')).toContainText('按顺序敲下面的鼓');
    await expect(page.getByTestId('drum-submit')).toBeDisabled();

    await pads.first().click();
    await expect(page.getByTestId('drum-input')).not.toContainText('按顺序敲下面的鼓');
    await page.getByTestId('drum-back').click();
    await expect(page.getByTestId('drum-input')).toContainText('按顺序敲下面的鼓');
  });

  test('声调烤炉 - 音高尺拿不到麦克风时退回纯手动', async ({ page }) => {
    await page.goto('/games/tone-detective?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('pitch-meter')).toBeVisible();
    await expect(page.getByTestId('pitch-result')).toContainText('还没测');

    // 无头浏览器没有麦克风权限：要么没有接口，要么直接拒绝，两条路都提示手动
    await page.getByTestId('pitch-start').click();
    await expect(page.getByTestId('pitch-hint')).toContainText(/麦克风|允许/);
    await expect(page.getByTestId('oven-1')).toBeEnabled();
  });

  test('识字招牌铺 - 左架偏旁 + 右架部件，刷墨后招牌挂上街', async ({ page }) => {
    await page.goto('/games/hanzi-signshop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const stage = page.locator('[data-testid="hanzi-signshop"]');
    await expect(stage).toBeVisible();
    // 首单是「妈」：女 管意思 + 马 管读音（种子 777 的固定第一单）
    await expect(page.locator('[data-testid="signboard-count"]')).toHaveText('0');
    await expect(page.locator('[data-testid="brush-btn"]')).toHaveCount(0);

    await page.locator('[data-testid="left-option-woman"]').click();
    await expect(page.locator('[data-testid="brush-btn"]')).toHaveCount(0);
    await page.locator('[data-testid="right-option-ma"]').click();
    await page.locator('[data-testid="brush-btn"]').click();

    await expect(page.locator('[data-testid="signboard-count"]')).toHaveText('1');
    await expect(page.locator('[data-testid="lanterns"]')).toHaveAttribute('data-count', '4');
  });

  test('识字招牌铺 - 偏旁选错熄一盏灯笼，灯笼归零收摊', async ({ page }) => {
    await page.goto('/games/hanzi-signshop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // 第一单「妈」：先放错的偏旁（口），灯笼 4 → 3
    await page.locator('[data-testid="left-option-mouth"]').click();
    await page.locator('[data-testid="right-option-ma"]').click();
    await page.locator('[data-testid="brush-btn"]').click();

    await expect(page.locator('[data-testid="lanterns"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="signboard-count"]')).toHaveText('0');
  });

  test('算术便利店 - 钱箱取硬币凑找零，收下后进下一单', async ({ page }) => {
    await page.goto('/games/money-shop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="money-shop"]')).toBeVisible();
    // 种子 777 的第一单：曲奇 3 元 2 角，付 5 元，该找 1 元 8 角
    await expect(page.locator('[data-testid="change-amount"]')).toHaveText('1 元 8 角');
    await expect(page.locator('[data-testid="order-count"]')).toHaveText('0');
    await expect(page.locator('[data-testid="change-btn"]')).toBeDisabled();

    await page.locator('[data-testid="coin-100"]').click();
    await page.locator('[data-testid="coin-50"]').click();
    for (let i = 0; i < 3; i++) await page.locator('[data-testid="coin-10"]').click();
    await expect(page.locator('[data-testid="purse-total"]')).toHaveText('1 元 8 角');
    await expect(page.locator('[data-testid="purse-count"]')).toHaveText('5');

    await page.locator('[data-testid="change-btn"]').click();
    await expect(page.locator('[data-testid="order-count"]')).toHaveText('1');
    await expect(page.locator('[data-testid="hearts"]')).toHaveAttribute('data-count', '4');
  });

  test('算术便利店 - 找少掉一颗好评', async ({ page }) => {
    await page.goto('/games/money-shop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.locator('[data-testid="coin-100"]').click();
    await page.locator('[data-testid="change-btn"]').click();

    await expect(page.locator('[data-testid="hearts"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="money-tip"]')).toContainText('还差');
  });

  test('钟表维修铺 - 拨针到报修时刻，交活儿修好一块', async ({ page }) => {
    await page.goto('/games/clock-shop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const dial = page.locator('[data-testid="dial"]');
    await expect(dial).toBeVisible();
    const hour = Number(await dial.getAttribute('data-hour'));
    const minute = Number(await dial.getAttribute('data-minute'));
    await expect(page.locator('[data-testid="order-count"]')).toHaveText('0/3 单');
    await expect(page.locator('[data-testid="readout"]')).toHaveText('12:00');

    for (let i = 0; i < minute / 5; i++) await page.locator('[data-testid="minute-plus"]').click();
    for (let i = 0; i < hour % 12; i++) await page.locator('[data-testid="hour-plus"]').click();
    await page.locator('[data-testid="deliver-btn"]').click();

    await expect(page.locator('[data-testid="order-count"]')).toHaveText('1/3 单');
    await expect(page.locator('[data-testid="hearts"]')).toHaveAttribute('data-count', '4');
  });

  test('钟表维修铺 - 拖动长针能拨分针', async ({ page }) => {
    await page.goto('/games/clock-shop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const dial = page.locator('[data-testid="dial"]');
    await dial.scrollIntoViewIfNeeded();
    const handle = page.locator('[data-testid="minute-handle"]');
    const grip = await handle.boundingBox();
    const box = await dial.boundingBox();
    if (!grip || !box) throw new Error('表盘没有渲染出来');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const r = box.width * 0.308;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(cx + r, cy, { steps: 10 });
    await page.mouse.up();

    const deg = Number(await page.locator('[data-testid="minute-hand"]').getAttribute('data-deg'));
    expect(deg).toBeGreaterThan(70);
    expect(deg).toBeLessThan(110);
  });

  test('钟表维修铺 - 没拨对就交活儿会少一次修好', async ({ page }) => {
    await page.goto('/games/clock-shop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const dial = page.locator('[data-testid="dial"]');
    const hour = Number(await dial.getAttribute('data-hour'));
    const minute = Number(await dial.getAttribute('data-minute'));
    if (hour === 12 && minute === 0) await page.locator('[data-testid="hour-plus"]').click();
    await page.locator('[data-testid="deliver-btn"]').click();

    await expect(page.locator('[data-testid="hearts"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="clock-tip"]')).toContainText(/分针|时针/);
  });

  test('笔画装配线 - 按笔顺装完一块字牌', async ({ page }) => {
    await page.goto('/games/stroke-line?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // seed=777 第一块是「人」：先撇后捺
    await expect(page.locator('[data-testid="customer-line"]')).toContainText('人');
    await page.locator('[data-testid="part-pie"]').click();
    // 装一笔，纸格里的字就真的多出一笔（笔画轮廓来自 /hanzi/*.json）
    await expect(page.locator('[data-testid="sign-preview"]')).toHaveAttribute('data-placed', '1', {
      timeout: 5000,
    });
    await page.locator('[data-testid="part-na"]').click();

    await expect(page.locator('[data-testid="sign-count"]')).toHaveText('1', { timeout: 5000 });
    await expect(page.locator('[data-testid="sign-wall"]')).toContainText('人');
    await expect(page.locator('[data-testid="ink"]')).toHaveAttribute('data-count', '4');
  });

  test('笔画装配线 - 装错一笔会掉一格墨水', async ({ page }) => {
    await page.goto('/games/stroke-line?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // 「人」第一笔是撇，这里先装横折
    await page.locator('[data-testid="part-hengzhe"]').click();

    await expect(page.locator('[data-testid="ink"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="stroke-tip"]')).toContainText('不该用');
    await expect(page.locator('[data-testid="remaining"]')).toHaveText('2');
  });
  test('包裹分拣站 - 扫到对的分区才装上车', async ({ page }) => {
    await page.goto('/games/parcel-sort?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const target = page.locator('[data-testid="target-bin"]');
    const belt = page.locator('[data-testid="belt-parcel"]');
    await expect(target).toHaveAttribute('data-bin', /food|book|toy/);
    for (let i = 0; i < 12; i += 1) {
      if ((await target.getAttribute('data-bin')) === (await belt.getAttribute('data-bin'))) break;
      await page.locator('[data-testid="next-btn"]').click();
    }
    expect(await target.getAttribute('data-bin')).toBe(await belt.getAttribute('data-bin'));
    await page.locator('[data-testid="accept-btn"]').click();

    await expect(page.locator('[data-testid="parcel-score"]')).toContainText('12');
    await expect(page.locator('[data-testid="tape"]')).toHaveAttribute('data-count', '4');
  });

  test('包裹分拣站 - 分区不对白贴一卷胶带', async ({ page }) => {
    await page.goto('/games/parcel-sort?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const target = page.locator('[data-testid="target-bin"]');
    const belt = page.locator('[data-testid="belt-parcel"]');
    for (let i = 0; i < 12; i += 1) {
      if ((await target.getAttribute('data-bin')) !== (await belt.getAttribute('data-bin'))) break;
      await page.locator('[data-testid="next-btn"]').click();
    }
    await page.locator('[data-testid="accept-btn"]').click();

    await expect(page.locator('[data-testid="tape"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="parcel-tip"]')).toContainText('白贴');
  });

  test('单词烘焙房 - 摆好字母架与空烤盘，烤箱按钮不能点', async ({ page }) => {
    await page.goto('/games/word-bake?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="burn-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="word-count"]')).toHaveAttribute('data-count', '0');
    expect(await page.locator('[data-testid^="slot-"]').count()).toBeGreaterThanOrEqual(3);
    expect(await page.locator('[data-testid^="tile-"]').count()).toBe(6);
    await expect(page.locator('[data-testid="bake-btn"]')).toBeDisabled();
    await expect(page.locator('[data-testid="order"]')).toContainText('蛋糕');
  });

  test('单词烘焙房 - 字母放错就烤糊一次', async ({ page }) => {
    // seed=700 的第一单是 map，字母架第一块是 p：点它一定是错的
    await page.goto('/games/word-bake?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const burns = page.locator('[data-testid="burn-count"]');
    await expect(burns).toHaveAttribute('data-count', '3');
    await page.locator('[data-testid="tile-0"]').click();

    await expect(burns).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="slot-0"]')).toHaveAttribute('data-filled', '0');
    await expect(page.locator('[data-testid="bake-tip"]')).toContainText('烤糊');
  });

  test('句子小火车 - 摆出空车厢与词卡架，提示里没有英语拼写', async ({ page }) => {
    // seed 909 第一列：She / is / happy，词卡架 6 张（3 正确 + 3 干扰）。
    await page.goto('/games/sentence-train?seed=909');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('ticket-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('sentence-count')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid^="car-"]')).toHaveCount(3);
    await expect(page.locator('[data-testid^="tile-"]')).toHaveCount(6);
    const hint = await page.getByTestId('hint').innerText();
    expect(hint).not.toContain('She');
    await expect(page.getByTestId('train-result')).toHaveCount(0);
  });

  test('句子小火车 - 词挂错就废一张车票，车厢还是空的', async ({ page }) => {
    await page.goto('/games/sentence-train?seed=909');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // tile-0 = father，第一列第一个词是 She，点它必错。
    await expect(page.getByTestId('tile-0')).toHaveAttribute('data-word', 'father');
    await page.getByTestId('tile-0').click();
    await expect(page.getByTestId('ticket-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('car-0')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('train-tip')).toContainText('挂错');
  });

  test('大小比较天平 - 两盘不等重才开局，补平较轻一盘就成交', async ({ page }) => {
    await page.goto('/games/compare-balance?seed=7');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const leftBox = page.locator('[data-testid="gem-left-count"]');
    const rightBox = page.locator('[data-testid="gem-right-count"]');
    const left = Number(await leftBox.getAttribute('data-count'));
    const right = Number(await rightBox.getAttribute('data-count'));
    expect(left).not.toBe(right);
    await expect(page.locator('[data-testid="pool-count"]')).toHaveAttribute('data-count', '8');

    const lighter = left < right ? 'left' : 'right';
    for (let i = 0; i < Math.abs(left - right); i++) {
      await page.locator('[data-testid="drop-' + lighter + '"]').click();
    }
    await expect(page.locator('[data-testid="balance-tip"]')).toContainText('成交');
  });

  test('大小比较天平 - 往重的一盘硬放会作废这一秤', async ({ page }) => {
    await page.goto('/games/compare-balance?seed=7');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const left = Number(
      await page.locator('[data-testid="gem-left-count"]').getAttribute('data-count')
    );
    const right = Number(
      await page.locator('[data-testid="gem-right-count"]').getAttribute('data-count')
    );
    const heavier = left > right ? 'left' : 'right';
    const cap = Math.abs(left - right) + 2;
    for (let i = 0; i < cap; i++) {
      await page.locator('[data-testid="drop-' + heavier + '"]').click();
    }
    await expect(page.locator('[data-testid="balance-tip"]')).toContainText('放太多');
  });

  test('声调烤炉 - 摆出四个烤炉，放错炉子就烤糊一次', async ({ page }) => {
    // seed=2026 的第一炉是 gǒu（第三声）：点第一声的炉子一定是错的
    await page.goto('/games/tone-detective?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="burn-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="bread-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 炉');
    expect(await page.locator('[data-testid^="oven-"][data-tone]').count()).toBe(4);

    await page.locator('[data-testid="oven-1"]').click();
    await expect(page.locator('[data-testid="burn-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="tone-tip"]')).toContainText('烤糊');
  });

  test('听音取词牌 - 挂对词牌就上订单夹', async ({ page }) => {
    // seed=1234 的第一单是 milk，答案是第二块牌（牛奶）
    await page.goto('/games/word-match?seed=1234');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="miss-count"]')).toHaveAttribute('data-count', '4');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 单');
    await expect(page.locator('[data-testid="hang"]')).toContainText('还空着');

    await page.locator('[data-testid="card-1"]').click();
    await expect(page.locator('[data-testid="hang"]')).toContainText('牛奶');
    await expect(page.locator('[data-testid="match-tip"]')).toContainText('一挂就对');
  });

  test('数独小岛 - 开局只留空格，放错数字少一次潮汐', async ({ page }) => {
    // seed=999 的第一个空格是 (0,1)，答案是 4，放 1 必错
    await page.goto('/games/sudoku-isle?seed=999');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="mistake-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="cell-progress"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('1–4');
    expect(await page.locator('[data-testid^="cell-r"]').count()).toBe(16);
    expect(await page.locator('[data-testid^="cell-r"][data-given="1"]').count()).toBe(8);
    expect(await page.locator('[data-testid^="pad-"]').count()).toBe(4);

    await page.locator('[data-testid="cell-r0c1"]').click();
    await page.locator('[data-testid="pad-1"]').click();
    await expect(page.locator('[data-testid="mistake-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="cell-r0c1"]')).toHaveAttribute('data-value', '0');
    await expect(page.locator('[data-testid="sudoku-tip"]')).toContainText('这一格不是');
  });

  test('数独小岛 - 放对数字就钉住这一格', async ({ page }) => {
    await page.goto('/games/sudoku-isle?seed=999');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.locator('[data-testid="cell-r0c1"]').click();
    await page.locator('[data-testid="pad-4"]').click();
    await expect(page.locator('[data-testid="cell-r0c1"]')).toHaveAttribute('data-value', '4');
    await expect(page.locator('[data-testid="cell-progress"]')).toHaveAttribute('data-count', '1');
    await expect(page.locator('[data-testid="sudoku-tip"]')).toContainText('放对了');
  });
  test('错别字侦探 - 圈出错字再挑对正确写法', async ({ page }) => {
    // seed=2026 第一案是「大阳出来了，天气真暖。」：错字在第 0 位，正确写法是候选里的第 2 块（太）
    await page.goto('/games/typo-detective?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="magnifier-count"]')).toHaveAttribute(
      'data-count',
      '4'
    );
    await expect(page.locator('[data-testid="case-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 案');
    await expect(page.locator('[data-testid="fix-panel"]')).toContainText('先在句子里圈出错字');

    await page.locator('[data-testid="char-0"]').click();
    await expect(page.locator('[data-testid="char-0"]')).toHaveAttribute('data-state', 'spotted');
    await expect(page.locator('[data-testid="typo-tip"]')).toContainText('圈对啦');
    expect(await page.locator('[data-char]').count()).toBe(4);

    await page.locator('[data-testid="fix-1"]').click();
    await expect(page.locator('[data-testid="char-0"]')).toHaveAttribute('data-state', 'fixed');
    await expect(page.locator('[data-testid="char-0"]')).toHaveText('太');
  });

  test('错别字侦探 - 圈错字就少一次放大镜', async ({ page }) => {
    await page.goto('/games/typo-detective?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // 第 1 位是「阳」，没写错
    await page.locator('[data-testid="char-1"]').click();
    await expect(page.locator('[data-testid="magnifier-count"]')).toHaveAttribute(
      'data-count',
      '3'
    );
    await expect(page.locator('[data-testid="char-1"]')).toHaveAttribute('data-state', 'plain');
    await expect(page.locator('[data-testid="typo-tip"]')).toContainText('没写错');
  });
  test('病句法庭 - 判成有毛病就摊开病因选项', async ({ page }) => {
    // seed=2026 第一堂是「我第一个先交了作业。」（重复啰嗦），正确病因在第 3 块（reason-2）
    await page.goto('/games/courtroom-reaction?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="gavel-count"]')).toHaveAttribute('data-count', '4');
    await expect(page.locator('[data-testid="case-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 堂');
    await expect(page.locator('[data-testid="docket"]')).toContainText('我第一个先交了作业');
    await expect(page.locator('[data-testid="reason-panel"]')).toHaveCount(0);

    await page.locator('[data-testid="verdict-bad"]').click();
    await expect(page.locator('[data-testid="reason-panel"]')).toBeVisible();
    expect(await page.locator('[data-reason]').count()).toBe(3);
    await expect(page.locator('[data-testid="court-tip"]')).toContainText('判对了');

    await page.locator('[data-testid="reason-2"]').click();
    await expect(page.locator('[data-testid="case-count"]')).toHaveAttribute('data-count', '1');
  });

  test('病句法庭 - 把病句判成通顺就少一次法槌', async ({ page }) => {
    await page.goto('/games/courtroom-reaction?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.locator('[data-testid="verdict-ok"]').click();
    await expect(page.locator('[data-testid="court-tip"]')).toContainText('确实有毛病');
    expect(await page.locator('[data-testid="gavel-count"]').getAttribute('data-count')).not.toBe(
      '4'
    );
  });

  test('十进制装桶厂 - 位值点错就溢缸', async ({ page }) => {
    // seed=2026 第一单要 52 桶（十位 5、个位 2），点千位带必超
    await page.goto('/games/production-chain?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="miss-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="order-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('52');
    await expect(page.locator('[data-testid="load"]')).toHaveAttribute('data-target', '52');
    expect(await page.locator('[data-testid^="bucket-"]').count()).toBe(4);
    expect(await page.locator('[data-testid^="belt-"]').count()).toBe(4);

    await page.locator('[data-testid="belt-3"]').click();
    await expect(page.locator('[data-testid="miss-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="chain-tip"]')).toContainText('溢缸');
    await expect(page.locator('[data-testid="load"]')).toHaveAttribute('data-loaded', '0');
  });

  test('十进制装桶厂 - 按位送满就换下一单', async ({ page }) => {
    await page.goto('/games/production-chain?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    for (let i = 0; i < 5; i += 1) await page.locator('[data-testid="belt-1"]').click();
    await expect(page.locator('[data-testid="load"]')).toHaveAttribute('data-loaded', '50');
    await page.locator('[data-testid="belt-0"]').click();
    await page.locator('[data-testid="belt-0"]').click();
    await expect(page.locator('[data-testid="chain-tip"]')).toContainText('正好');
    await expect(page.locator('[data-testid="order-count"]')).toHaveAttribute('data-count', '1');
  });

  test('口算守城 - 算错就破一段城墙', async ({ page }) => {
    // seed=2026 第一波 4 + 11 = ?，0 号炮位是 13，必错
    await page.goto('/games/castle-defense?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="wall-count"]')).toHaveAttribute('data-count', '4');
    await expect(page.locator('[data-testid="wave-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 波');
    await expect(page.locator('[data-testid="question"]')).toContainText('=');
    expect(await page.locator('[data-value]').count()).toBe(4);

    await page.locator('[data-testid="turret-0"]').click();
    await expect(page.locator('[data-testid="wall-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="defense-tip"]')).toContainText('撞破');
  });

  test('口算守城 - 算对就把怪物轰回去', async ({ page }) => {
    await page.goto('/games/castle-defense?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.locator('[data-testid="turret-2"]').click();
    await expect(page.locator('[data-testid="defense-tip"]')).toContainText('轰回去');
    await expect(page.locator('[data-testid="wave-count"]')).toHaveAttribute('data-count', '1');
    await expect(page.locator('[data-testid="wall-count"]')).toHaveAttribute('data-count', '4');
  });

  test('成语对牌 - 缺一个字的成语摆上牌桌', async ({ page }) => {
    // seed=2026 第一局「雪中送炭」，题面 雪 中 ○ 炭，牌是 送/补/色/点
    await page.goto('/games/idiom-duel?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="quill-count"]')).toHaveAttribute('data-count', '4');
    await expect(page.locator('[data-testid="duel-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 局');
    await expect(page.locator('[data-testid="prompt"]')).toContainText('?');
    expect(await page.locator('[data-char]').count()).toBe(4);
  });

  test('成语对牌 - 压错折一支笔墨，压对就换下一局', async ({ page }) => {
    await page.goto('/games/idiom-duel?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // 1 号牌是「补」，补不成「雪中送炭」
    await page.locator('[data-testid="card-1"]').click();
    await expect(page.locator('[data-testid="quill-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="duel-tip"]')).toContainText('压不上');

    await page.locator('[data-testid="card-0"]').click();
    await expect(page.locator('[data-testid="duel-tip"]')).toContainText('压对了');
    await expect(page.locator('[data-testid="duel-count"]')).toHaveAttribute('data-count', '1');
  });

  test('成语对牌 - 萌可也坐在牌桌上，它压对的局记进比分', async ({ page }) => {
    // seed=2026 学徒档：萌可的计划是 [对, 错, 对, 对, 错, 对, 对, 对]，孩子这边的答案是 0,1,2,2,3,2,2,0
    await page.goto('/games/idiom-duel?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="rival-bar"]')).toContainText('萌可');
    await expect(page.locator('[data-testid="rival-score"]')).toHaveAttribute('data-score', '0');
    await expect(page.locator('[data-testid="rival-bar"]')).toContainText(
      '再压对 3 局就顺走一支笔墨'
    );

    // 第一局 0 号牌正合适：孩子压对，萌可也压对 → 它记 10 分
    await page.locator('[data-testid="card-0"]').click();
    await expect(page.locator('[data-testid="rival-score"]')).toHaveAttribute('data-score', '10');
    await expect(page.locator('[data-testid="duel-count"]')).toHaveAttribute('data-count', '1');

    // 第二局 1 号牌：萌可这局没压上，它的比分不动
    await page.locator('[data-testid="card-1"]').click();
    await expect(page.locator('[data-testid="duel-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="rival-score"]')).toHaveAttribute('data-score', '10');

    // 第三局 2 号牌：萌可又压对 → 20 分，再压对 1 局就顺走一支笔墨
    await page.locator('[data-testid="card-2"]').click();
    await expect(page.locator('[data-testid="rival-score"]')).toHaveAttribute('data-score', '20');
    await expect(page.locator('[data-testid="rival-bar"]')).toContainText(
      '再压对 1 局就顺走一支笔墨'
    );
  });

  test('故事岔路 - 摆出场景、两个说法与三次回看', async ({ page }) => {
    // seed=2026 第一处：先看哪里（问小猫 / 看断口）
    await page.goto('/games/story-fork?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="look-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="step-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="scene"]')).toContainText('铜铃');
    await expect(page.locator('[data-testid="order"]')).toContainText('第 1 处');
    expect(await page.locator('[data-ok]').count()).toBe(2);
  });

  test('故事岔路 - 选偏折一次回看，选对了故事往下走', async ({ page }) => {
    await page.goto('/games/story-fork?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    // 0 号说法是「先去问店里的小猫」，必错
    await page.locator('[data-testid="choice-0"]').click();
    await expect(page.locator('[data-testid="look-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="fork-tip"]')).toContainText('走偏');
    await expect(page.locator('[data-testid="step-count"]')).toHaveAttribute('data-count', '0');

    await page.locator('[data-testid="choice-1"]').click();
    await expect(page.locator('[data-testid="fork-tip"]')).toContainText('站得住');
    await expect(page.locator('[data-testid="step-count"]')).toHaveAttribute('data-count', '1');
  });
  test('小数装桶厂 - 点一次个位带就溢缸，按位送满才正好一单', async ({ page }) => {
    await page.goto('/games/decimal-chain?seed=2026');
    await page.getByRole('button', { name: /开始/ }).click();
    const miss = page.getByTestId('miss-count');
    await expect(miss).toHaveAttribute('data-count', '3');
    const load = page.getByTestId('load');
    await expect(load).toHaveAttribute('data-loaded', '0');
    await expect(page.getByTestId('order')).toContainText('0.46');
    await expect(page.getByTestId('belt-3')).toHaveAttribute('data-label', '1');
    await page.getByTestId('belt-3').click();
    await expect(miss).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('dec-tip')).toContainText('溢缸');
    await expect(load).toHaveAttribute('data-loaded', '0');

    for (let i = 0; i < 4; i += 1) await page.getByTestId('belt-2').click();
    for (let i = 0; i < 6; i += 1) await page.getByTestId('belt-1').click();
    await expect(page.getByTestId('dec-tip')).toContainText('正好');
    await expect(page.getByTestId('order-count')).toHaveAttribute('data-count', '1');
    await expect(load).toHaveAttribute('data-loaded', '0');
  });

  test('算式侦探 - 圈错一行少一次放大镜，圈对了摊开正确结果', async ({ page }) => {
    await page.goto('/games/equation-detective?seed=2026');
    await page.getByRole('button', { name: /开始/ }).click();
    const miss = page.getByTestId('miss-count');
    await expect(miss).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('case-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('step-0')).toContainText('26 + 10 = 38');

    await page.getByTestId('step-1').click();
    await expect(miss).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('eq-tip')).toContainText('验算没错');
    await expect(page.getByTestId('step-1')).toHaveAttribute('data-wrong', '0');
    await expect(page.getByTestId('case-count')).toHaveAttribute('data-count', '0');

    await page.getByTestId('step-0').click();
    await expect(page.getByTestId('eq-tip')).toContainText('找到了');
    await expect(page.getByTestId('eq-tip')).toContainText('36');
    await expect(page.getByTestId('step-0')).toHaveAttribute('data-wrong', '1');
    await expect(page.getByTestId('case-count')).toHaveAttribute('data-count', '1');
  });

  test('节拍算数 - 敲对个位就前进一拍', async ({ page }) => {
    await page.goto('/games/beat-math?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.locator('[data-testid="miss-count"]')).toHaveAttribute('data-count', '3');
    await expect(page.locator('[data-testid="beat-count"]')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid="beat"]')).toContainText('= ?');
    expect(await page.locator('[data-done]').count()).toBe(8);
    expect(await page.locator('[data-digit]').count()).toBe(10);

    const text = await page.locator('[data-testid="beat"]').innerText();
    const m = text.match(/(\d+)\s*([+−])\s*(\d+)\s*=\s*\?/);
    expect(m).not.toBeNull();
    const left = Number(m![1]);
    const right = Number(m![3]);
    const answer = m![2] === '+' ? left + right : left - right;
    const digit = ((answer % 10) + 10) % 10;

    await page.locator('[data-testid="key-' + digit + '"]').click();
    await expect(page.locator('[data-testid="beat-tip"]')).toContainText('正好一拍');
    await expect(page.locator('[data-testid="beat-count"]')).toHaveAttribute('data-count', '1');
  });

  test('节拍算数 - 敲偏个位就少一次机会', async ({ page }) => {
    await page.goto('/games/beat-math?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const text = await page.locator('[data-testid="beat"]').innerText();
    const m = text.match(/(\d+)\s*([+−])\s*(\d+)\s*=\s*\?/);
    expect(m).not.toBeNull();
    const left = Number(m![1]);
    const right = Number(m![3]);
    const answer = m![2] === '+' ? left + right : left - right;
    const wrong = ((((answer % 10) + 10) % 10) + 1) % 10;

    await page.locator('[data-testid="key-' + wrong + '"]').click();
    await expect(page.locator('[data-testid="miss-count"]')).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-testid="beat-tip"]')).toContainText('敲偏');
  });

  test('萌可冒险地图 - 按主题区列出全部关卡并指向下一关', async ({ page }) => {
    await page.goto('/games/adventure');
    await expect(page.getByTestId('adventure-map')).toBeVisible();
    await expect(page.getByTestId('layer-5')).toBeVisible();
    await expect(page.getByTestId('level-21')).toBeVisible();
    await expect(page.getByTestId('layer-1')).toHaveAttribute('data-unlocked', '1');
    await expect(page.getByTestId('layer-2')).toHaveAttribute('data-unlocked', '0');
    // 第一区开着门，卡牌可点；第二区还锁着，卡牌灰掉
    const openCard = page.getByTestId('layer-1').locator('[data-locked="0"]').first();
    await expect(openCard).toBeVisible();
    await expect(page.getByTestId('layer-2').locator('[data-locked="1"]').first()).toBeVisible();
    await expect(page.getByTestId('layer-2')).toContainText('还要再通关');
    await expect(page.getByTestId('adventure-progress')).toContainText('已通关');
    await expect(page.getByTestId('layer-reward-1')).toHaveAttribute('data-claimable', '0');
    await expect(page.getByTestId('layer-reward-1')).toContainText('再通关');
    await expect(page.getByTestId('layer-reward-3')).toContainText('开门后');
    await expect(page.getByTestId('adventure-progress')).toContainText('层奖励：已领 0/5');
    await expect(page.getByTestId('adventure-next')).toContainText('拼音码头');

    await openCard.getByRole('link').click();
    await expect(page).toHaveURL(/\/games\/[a-z-]+$/);
  });

  test('萌可冒险地图 - 换设备清缓存后，星星从服务端台账补回来', async ({ page }) => {
    // 台账接口用 route 拦下来给一份「这台设备没见过」的记录：
    // 走的是页面真实的取数 → 合并 → 渲染链路，只是数据源换成固定值。
    await page.route('**/api/games/stats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stats: { 'pinyin-eliminate': { best: 88, plays: 7, level: 2 } },
        }),
      });
    });
    await page.goto('/games/adventure');
    // 模拟新手机：本机 localStorage 一片空白。
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // 关卡卡片的 testid 编号是 games 数组下标，插一个游戏就会整体串位；
    // 用 data-game-id 定位，稳定不受新增游戏影响。
    const card = page.locator('[data-game-id="pinyin-eliminate"]');
    await expect(card).toHaveAttribute('data-cleared', '1');
    // 7 局 + 第 2 档 = 三星；本地没有任何记录，这三颗星只能来自服务端。
    await expect(card).toHaveAttribute('data-stars', '3');
    await expect(card.locator('[data-testid^="stars-"]')).toHaveText('★★★');
    await expect(card).toContainText('88');
    await expect(page.getByTestId('adventure-progress')).toContainText('已通关 1');
  });
  test('萌可冒险地图 - 层奖励领了记进台账，换设备后仍是已领', async ({ page }) => {
    // 拼音码头现在 7 关（加了声调滑梯），4/7 只有 57%，卡在六成门槛外。
    // 写全列表而不是写死 4 个：日后这层再加关卡，比例仍然远超六成。
    const stats: Record<string, { best: number; plays: number; level: number }> = {};
    for (const id of [
      'pinyin-eliminate',
      'pinyin-spell',
      'tone-detective',
      'tone-slide',
      'letter-adventure',
      'word-chain',
      'sentence-train',
    ]) {
      stats[id] = { best: 90, plays: 1, level: 1 };
    }
    await page.route('**/api/games/stats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ stats }),
      });
    });
    let posted: unknown = null;
    await page.route('**/api/games/layer-rewards', async (route) => {
      if (route.request().method() === 'POST') {
        posted = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, claimed: 'pinyin', duplicate: false }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ claimed: [] }),
      });
    });

    await page.goto('/games/adventure');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const bar = page.getByTestId('layer-reward-1');
    await expect(bar).toHaveAttribute('data-claimable', '1');
    await bar.getByRole('button').click();
    await expect(bar).toHaveAttribute('data-claimed', '1');
    await expect(page.getByTestId('reward-toast')).toContainText('拼音勋章');
    expect(posted).toEqual({ layerId: 'pinyin' });

    // 换设备：本机留痕清空，只有台账里记着这一枚。
    await page.evaluate(() => localStorage.clear());
    await page.unroute('**/api/games/layer-rewards');
    await page.route('**/api/games/layer-rewards', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ claimed: ['pinyin'] }),
      });
    });
    await page.reload();
    await expect(page.getByTestId('layer-reward-1')).toHaveAttribute('data-claimed', '1');
    await expect(page.getByTestId('adventure-progress')).toContainText('层奖励：已领 1/5');
    await expect(page.getByTestId('layer-reward-1').getByRole('button')).toHaveCount(0);
  });

  test('小游戏 - 换设备后默契等级从台账补回来', async ({ page }) => {
    // 台账里记着这只萌可已经攒了 600 默契（Lv.4 魔法挚友），本机什么都没有。
    await page.route('**/api/games/stats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ bond: { courageping: { xp: 600, plays: 6 } } }),
      });
    });
    await page.goto('/games/math-challenge');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByText(/默契 Lv\.4 · 魔法挚友/)).toBeVisible();
  });

  test('句子小火车 - 换设备后档位从台账补回来，开局就是巧匠', async ({ page }) => {
    // 台账里记着这台孩子已经在第 2 档玩过 9 局、最高 240 分；本机什么都没有。
    await page.route('**/api/games/stats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stats: { 'sentence-train': { best: 240, plays: 9, level: 2 } },
        }),
      });
    });
    await page.goto('/games/sentence-train');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // 档位按钮的 aria-pressed 就是「当前档位」；换设备后应从台账升到巧匠。
    await expect(page.getByRole('button', { name: /巧匠/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('sentence-count')).toHaveAttribute('data-count', '0');
    // 巧匠档 3 张车票，本地没有任何记录时这张票数只能来自台账里的 level。
    await expect(page.getByTestId('ticket-count')).toHaveAttribute('data-count', '3');
  });

  test('数轴跳格子 - 摆好站牌、数轴与卡片，青蛙站在 0', async ({ page }) => {
    await page.goto('/games/number-hop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('hop-count')).toHaveAttribute('data-count', '4');
    await expect(page.getByTestId('station-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('frog')).toHaveAttribute('data-pos', '0');
    const cards = page.locator('[data-testid^="card-"]');
    expect(await cards.count()).toBeGreaterThanOrEqual(3);
    await expect(page.getByTestId('station')).toContainText('跳到');
    await expect(page.getByTestId('station')).toContainText('正好落到');
  });

  test('数轴跳格子 - 跳过头就掉河里，废一次跳数', async ({ page }) => {
    await page.goto('/games/number-hop?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const stationText = await page.getByTestId('station').innerText();
    const target = Number(/跳到 (\d+)/.exec(stationText)?.[1]);
    expect(target).toBeGreaterThan(0);
    const cards = page.locator('[data-testid^="card-"]');
    const n = await cards.count();
    let overshoot = -1;
    for (let i = 0; i < n; i += 1) {
      const v = Number(await cards.nth(i).getAttribute('data-value'));
      if (v > target) {
        overshoot = i;
        break;
      }
    }
    expect(overshoot).toBeGreaterThanOrEqual(0);
    await cards.nth(overshoot).click();
    await expect(page.getByTestId('hop-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('frog')).toHaveAttribute('data-pos', '0');
    await expect(page.getByTestId('hop-tip')).toContainText('冲过头');
    await expect(cards.nth(overshoot)).toHaveAttribute('data-used', '0');
  });

  test('偏旁锻造铺 - 摆好招牌、空字坯与部件架', async ({ page }) => {
    await page.goto('/games/radical-forge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('ink-count')).toHaveAttribute('data-count', '4');
    await expect(page.getByTestId('char-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '0');
    const parts = page.locator('[data-testid^="part-"]');
    await expect(parts).toHaveCount(4);
    await expect(page.getByTestId('sign')).toContainText('先放偏旁');
    await expect(page.getByTestId('forge-tip')).toContainText('偏旁');
  });

  test('偏旁锻造铺 - 取错部件废一滴墨，字坯不动', async ({ page }) => {
    // seed=700 第一块字坯是「吗」（口+马），部件架第一张「忄」不是它的任何一半。
    await page.goto('/games/radical-forge?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const parts = page.locator('[data-testid^="part-"]');
    await expect(parts.first()).toHaveAttribute('data-part', '忄');
    await parts.first().click();
    await expect(page.getByTestId('ink-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('forge-tip')).toContainText('废一滴墨');
    await expect(parts.first()).toHaveAttribute('data-used', '0');
  });

  test('偏旁锻造铺 - 连续两个字同一个右半，摆出整个青字家族', async ({ page }) => {
    // seed=777 前两块字坯是「请」（讠+青）与「情」（忄+青）：打完第一块，第二块就是同家族。
    await page.goto('/games/radical-forge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const rack = page.getByTestId('rack');
    await rack.getByText('讠', { exact: true }).click();
    await rack.getByText('青', { exact: true }).click();
    await expect(page.getByTestId('char-count')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('sign')).toContainText('情');
    await rack.getByText('忄', { exact: true }).click();
    await rack.getByText('青', { exact: true }).click();
    await expect(page.getByTestId('family-count')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('family-note')).toContainText('同一个右半「青」');
    await expect(page.getByTestId('family-note')).toContainText('清');
  });
  test('草原食物链 - 摆好提示卡、起点槽位与生物卡', async ({ page }) => {
    await page.goto('/games/food-chain?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('energy-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('chain-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('tile-0')).toHaveAttribute('data-step', 'sun');
    await expect(page.getByTestId('hint')).toContainText('草');
    await expect(page.getByTestId('hint')).toContainText('青蛙');
    await expect(page.getByTestId('chain-tip')).toContainText('谁吃谁');
  });

  test('草原食物链 - 接对一环往前一格，整链接通给出科普', async ({ page }) => {
    await page.goto('/games/food-chain?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const rack = page.getByTestId('rack');
    await rack.getByText('毛毛虫', { exact: true }).click();
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('chain-tip')).toContainText('再找下一环');
    await rack.getByText('小鸟', { exact: true }).click();
    await expect(page.getByTestId('chain-tip')).toContainText('一次都没断');
    await expect(page.getByTestId('eco-note')).toContainText('树叶');
    await expect(page.getByTestId('chain-count')).toHaveAttribute('data-count', '1');
  });

  test('草原食物链 - 接错一环就断链，那张卡还能再用', async ({ page }) => {
    await page.goto('/games/food-chain?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await page.getByTestId('tile-0').click();
    await expect(page.getByTestId('energy-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('chain-tip')).toContainText('断链');
    await expect(page.getByTestId('tile-0')).toHaveAttribute('data-used', '0');
  });

  test('电路开关 - 开局灯灭，串联组与并联组各一个', async ({ page }) => {
    await page.goto('/games/light-circuit?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('power-count')).toHaveAttribute('data-count', '7');
    await expect(page.getByTestId('lamp-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('bulb')).toHaveAttribute('data-lit', '0');
    await expect(page.getByTestId('group-0')).toHaveAttribute('data-kind', 'series');
    await expect(page.getByTestId('group-1')).toHaveAttribute('data-kind', 'parallel');
    await expect(page.locator('[data-testid^="sw-"]')).toHaveCount(4);
    await expect(page.getByTestId('light-prompt')).toContainText('最少拨 2 下');
  });

  test('电路开关 - 拨错开关会弹回去，还白费一格电', async ({ page }) => {
    await page.goto('/games/light-circuit?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777：串联两个都断开、并联两个都断开；把串联里已经合上的那个断开，灯只会更远
    await expect(page.getByTestId('sw-0')).toHaveAttribute('data-state', 'on');
    await page.getByTestId('sw-0').click();
    await expect(page.getByTestId('power-count')).toHaveAttribute('data-count', '6');
    await expect(page.getByTestId('sw-0')).toHaveAttribute('data-state', 'on');
    await expect(page.getByTestId('light-tip')).toContainText('弹回去');
  });

  test('电路开关 - 串联两个都合上就点亮，一次点亮有奖励', async ({ page }) => {
    await page.goto('/games/light-circuit?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 700：串联 0/1 都断开、并联 2/3 都合上 —— 只要合上 0、1 就亮
    await page.getByTestId('sw-0').click();
    await page.getByTestId('sw-1').click();
    await expect(page.getByTestId('bulb')).toHaveAttribute('data-lit', '1');
    await expect(page.getByTestId('light-tip')).toContainText('一次点亮');
    await expect(page.getByTestId('circuit-note')).toContainText('串联');
    await expect(page.getByTestId('lamp-count')).toHaveAttribute('data-count', '1');
  });

  test('时间问答 - 开局沙漏满、时间轴空着，卡片上写着时刻', async ({ page }) => {
    await page.goto('/games/time-teller?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('sand-count')).toHaveAttribute('data-count', '8');
    await expect(page.getByTestId('round-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('teller-prompt')).toContainText('先后顺序');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('card-3')).toHaveAttribute('data-used', '0');
    await expect(page.getByTestId('card-0')).toContainText('背书包上学');
  });

  test('时间问答 - 点早了沙漏漏一格，按先后顺序点就进时间轴', async ({ page }) => {
    await page.goto('/games/time-teller?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 第一轮先后：背书包上学 8:00 → 上体育课 16:00 → 吃晚饭 19:30 → 洗澡 20:00
    await page.getByTestId('card-3').click();
    await expect(page.getByTestId('sand-count')).toHaveAttribute('data-count', '7');
    await expect(page.getByTestId('card-3')).toHaveAttribute('data-used', '0');
    await expect(page.getByTestId('teller-tip')).toContainText('还没轮到');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '0');
    await page.getByTestId('card-0').click();
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('slot-0')).toContainText('背书包上学');
  });

  test('磁铁相吸相斥 - 开局磁力满、第一排三块磁铁和两张关系牌', async ({ page }) => {
    await page.goto('/games/magnet-poles?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('power-count')).toHaveAttribute('data-count', '7');
    await expect(page.getByTestId('puzzle-count')).toHaveAttribute('data-count', '0');
    await expect(page.locator('button[data-testid^="magnet-"]')).toHaveCount(3);
    await expect(page.locator('[data-testid^="link-"]')).toHaveCount(2);
    await expect(page.getByTestId('magnet-0')).toHaveAttribute('data-locked', '1');
    await expect(page.getByTestId('link-0')).toHaveAttribute('data-kind', 'repel');
    await expect(page.getByTestId('magnet-prompt')).toContainText('最少翻');
  });

  test('磁铁相吸相斥 - 翻错方向磁铁弹回原位，废掉一格磁力', async ({ page }) => {
    await page.goto('/games/magnet-poles?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 700 第一排初始 N N S、两张「相吸」牌：翻第 2 块反而更远
    await expect(page.getByTestId('magnet-1')).toHaveAttribute('data-polarity', 'N');
    await page.getByTestId('magnet-1').click();
    await expect(page.getByTestId('power-count')).toHaveAttribute('data-count', '6');
    await expect(page.getByTestId('magnet-1')).toHaveAttribute('data-polarity', 'N');
    await expect(page.getByTestId('link-0')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('magnet-tip')).toContainText('弹回');
  });
  test('反义词搭桥 - 按住木牌拖到桥板上，拖错了桥板裂一道缝', async ({ page }) => {
    await page.goto('/games/antonym-bridge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('plank-count')).toHaveAttribute('data-count', '4');
    await expect(page.getByTestId('bridge-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('plank')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('plank')).toContainText('放这里');
    await expect(page.getByTestId('left-word')).toHaveAttribute('data-word', '早');
    await expect(page.locator('[data-testid^="tile-"]')).toHaveCount(4);
    // seed 777：左岸「早」，木料是 假/晚/关/暗 → tile-0「假」拖过去必错
    await dragTo(page, 'tile-0', 'plank');
    await expect(page.getByTestId('plank-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('plank')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('tile-0')).toHaveAttribute('data-used', '0');
    await expect(page.getByTestId('bridge-tip')).toContainText('裂了一道缝');
  });

  test('反义词搭桥 - 拖对了桥接通，不方便拖也能先点木牌再点桥板', async ({ page }) => {
    await page.goto('/games/antonym-bridge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // tile-1「晚」是「早」的反义词
    await dragTo(page, 'tile-1', 'plank');
    await expect(page.getByTestId('plank')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('plank')).toContainText('晚');
    await expect(page.getByTestId('tile-1')).toHaveAttribute('data-used', '1');
    await expect(page.getByTestId('bridge-tip')).toContainText('接通');
    await expect(page.getByTestId('bridge-count')).toHaveAttribute('data-count', '1');
    // 第二座桥（冷 → 热）走点选降级路径：先点木牌选中，再点桥板放上去
    await page.getByTestId('tile-0').click();
    await expect(page.getByTestId('tile-0')).toHaveAttribute('data-selected', '1');
    await page.getByTestId('plank').click();
    await expect(page.getByTestId('plank')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('plank')).toContainText('热');
  });
  test('影子时钟 - 摆好蜡烛、杆子与影子木牌', async ({ page }) => {
    await page.goto('/games/shadow-clock?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('candle-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('clock-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('shadow-slot')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('shadow-slot')).toContainText('影子放这里');
    await expect(page.locator('[data-testid^="card-"]')).toHaveCount(4);
    await expect(page.getByTestId('shadow-prompt')).toContainText('太阳');
  });

  test('影子时钟 - 拖错了吹灭一根蜡烛，拖对了影子才落地', async ({ page }) => {
    await page.goto('/games/shadow-clock?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 第一个时刻是下午 5 点：影子该朝右且最长，card-0 是「右短」必然不对
    await expect(page.getByTestId('card-0')).toHaveAttribute('data-dir', 'right');
    await expect(page.getByTestId('card-0')).toHaveAttribute('data-len', '1');
    await dragTo(page, 'card-0', 'shadow-slot');
    await expect(page.getByTestId('candle-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('shadow-slot')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('shadow-tip')).toContainText('不对');
    // card-1 是「右长」，正是这个时刻该有的影子
    await dragTo(page, 'card-1', 'shadow-slot');
    await expect(page.getByTestId('shadow-slot')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('shadow-slot')).toHaveAttribute('data-dir', 'right');
    await expect(page.getByTestId('shadow-slot')).toHaveAttribute('data-len', '3');
    await expect(page.getByTestId('card-1')).toHaveAttribute('data-used', '1');
  });
  test('单词烘焙房 - 按住字母拖到烤盘上也能拼', async ({ page }) => {
    await page.goto('/games/word-bake?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 第一个单词是 box，字母架 zbdxok，第一个字母 b 在第 1 张
    await dragTo(page, 'tile-1', 'tray');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('slot-0')).toHaveText('b');
    await expect(page.getByTestId('tile-1')).toBeDisabled();
  });

  test('单词烘焙房 - 拖完一个字母马上点选下一个，点选不会被上一次拖拽吞掉', async ({ page }) => {
    await page.goto('/games/word-bake?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 第一个单词 box，字母架 zbdxok：拖 tile-1(b) 到烤盘，紧接着点 tile-4(o)
    await dragTo(page, 'tile-1', 'tray');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('tile-4')).toHaveAttribute('data-letter', 'o');
    await page.getByTestId('tile-4').click();
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('slot-1')).toHaveText('o');
    await expect(page.getByTestId('tile-4')).toBeDisabled();
  });

  test('偏旁锻造铺 - 按住偏旁拖到铁砧上就落位', async ({ page }) => {
    await page.goto('/games/radical-forge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 第一块字坯是「请」，部件架 讠 囗 日 青：拖到左槽放 讠，右槽放 青
    await dragTo(page, 'part-0', 'slot-0');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await dragTo(page, 'part-3', 'slot-1');
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('char-count')).toHaveAttribute('data-count', '1');
  });
  test('偏旁锻造铺 - 拖完一个部件马上点选下一个，点选不会被上一次拖拽吞掉', async ({ page }) => {
    await page.goto('/games/radical-forge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await dragTo(page, 'part-0', 'slot-0');
    await expect(page.getByTestId('slot-0')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '0');
    // 紧接着纯点选「青」：它直接落进右槽（旧 Hook 遗留的压制标记会把这一下吞掉）
    await page.getByTestId('part-3').click();
    await expect(page.getByTestId('slot-1')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('part-3')).toHaveAttribute('data-used', '1');
    await expect(page.getByTestId('char-count')).toHaveAttribute('data-count', '1');
  });

  test('声调滑梯 - 四级台阶、三格油，题目里没有拼音', async ({ page }) => {
    // seed 777 学徒档第一趟是「马儿」里的「马」（第三声）
    await page.goto('/games/tone-slide?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('lube-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('tone-count')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid^="step-"]')).toHaveCount(4);
    const prompt = await page.getByTestId('tone-prompt').innerText();
    expect(prompt).toContain('马儿');
    expect(prompt).toContain('「马」');
    expect(prompt).not.toContain('ma');
    await expect(page.getByTestId('tone-result')).toHaveCount(0);
  });

  test('声调滑梯 - 停错台阶漏一格油，小车还在起点', async ({ page }) => {
    await page.goto('/games/tone-slide?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 第一趟是第三声，停到第一级台阶一定错
    await page.getByTestId('step-1').click();

    await expect(page.getByTestId('lube-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('tone-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('step-1')).toHaveAttribute('data-landed', '0');
    await expect(page.getByTestId('tone-tip')).toContainText('这一级不对');
  });

  test('声调滑梯 - 按住小车拖到对的台阶上', async ({ page }) => {
    await page.goto('/games/tone-slide?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await dragTo(page, 'car', 'step-3');

    await expect(page.getByTestId('step-3')).toHaveAttribute('data-landed', '1');
    await expect(page.getByTestId('tone-tip')).toContainText('停对了');
    await expect(page.getByTestId('lube-count')).toHaveAttribute('data-count', '3');
  });

  test('声调滑梯 - 拖错一趟后马上点对的台阶，点选不会被上一次拖拽吞掉', async ({ page }) => {
    await page.goto('/games/tone-slide?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 第一趟第三声：先把小车拖到错的第一级（漏一格油），紧接着点第三级（台阶按钮没接 begin）
    await dragTo(page, 'car', 'step-1');
    await page.getByTestId('step-3').click();
    await expect(page.getByTestId('lube-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('step-3')).toHaveAttribute('data-landed', '1');
    await expect(page.getByTestId('tone-tip')).toContainText('停对了');
    await expect(page.getByTestId('tone-count')).toHaveAttribute('data-count', '1');
  });

  test('浮沉实验 - 三格水、第一盆是清水，物体卡上都写着密度', async ({ page }) => {
    // seed 777 学徒档第一盆：清水 1，木块 0.6 / 冰块 0.9 / 橡皮 1.2
    await page.goto('/games/float-sink?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('spill-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('round-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('liquid')).toHaveAttribute('data-density', '1');
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(3);
    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-density', '0.6');
    await expect(page.getByTestId('bin-float')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('bin-sink')).toHaveAttribute('data-count', '0');
    const prompt = await page.getByTestId('float-prompt').innerText();
    expect(prompt).toContain('清水');
    expect(prompt).toContain('比它轻的浮');
    await expect(page.getByTestId('float-result')).toHaveCount(0);
  });

  test('浮沉实验 - 木块放进沉筐就漏一格水，卡还留在桌上', async ({ page }) => {
    await page.goto('/games/float-sink?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 木块 0.6 比清水 1 轻，放进「沉下去」一定错
    await page.getByTestId('obj-0').click();
    await page.getByTestId('bin-sink').click();

    await expect(page.getByTestId('spill-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-placed', '0');
    await expect(page.getByTestId('bin-sink')).toHaveAttribute('data-count', '0');
    const tip = await page.getByTestId('float-tip').innerText();
    expect(tip).toContain('不对');
    expect(tip).toContain('0.6');
  });

  test('浮沉实验 - 按住物体卡拖进浮筐就落位', async ({ page }) => {
    await page.goto('/games/float-sink?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await dragTo(page, 'obj-0', 'bin-float');

    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-placed', '1');
    await expect(page.getByTestId('bin-float')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('spill-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('float-tip')).toContainText('轻，浮起来');
  });

  test('浮沉实验 - 拖完一个物体马上点选下一个再点筐，点选不会被上一次拖拽吞掉', async ({
    page,
  }) => {
    await page.goto('/games/float-sink?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 清水 1：拖木块(0.6)进浮筐，紧接着点冰卡(0.9)再点浮筐
    await dragTo(page, 'obj-0', 'bin-float');
    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-placed', '1');
    await page.getByTestId('obj-1').click();
    await expect(page.getByTestId('obj-1')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('bin-float').click();
    await expect(page.getByTestId('obj-1')).toHaveAttribute('data-placed', '1');
    await expect(page.getByTestId('bin-float')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('spill-count')).toHaveAttribute('data-count', '3');
  });

  test('口算达人 - 挂载即开工，第一题、倒计时与五格能量灯就位', async ({ page }) => {
    await page.goto('/games/oral-master?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('oral-master')).toBeVisible();
    await expect(page.getByTestId('oral-timer')).toHaveAttribute('data-count', '60');
    await expect(page.getByTestId('oral-battery')).toHaveText('20');
    await expect(page.getByTestId('oral-pips')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('oral-pips')).toHaveAttribute('data-charged', '0');
    await expect(page.getByTestId('oral-score')).toContainText('0');
    await expect(page.getByTestId('oral-question')).toContainText('=');
    await expect(page.getByTestId('oral-answer')).toHaveText('?');
    for (let d = 0; d <= 9; d += 1) {
      await expect(page.getByTestId('oral-key-' + d)).toBeVisible();
    }
    await expect(page.getByTestId('oral-back')).toBeVisible();
    await expect(page.getByTestId('oral-submit')).toBeVisible();
  });

  test('口算达人 - 敲对答案并网：+10、点亮第一格能量灯、换下一题', async ({ page }) => {
    await page.goto('/games/oral-master?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const before = await page.getByTestId('oral-question').innerText();
    const m = before.match(/(\d+)\s*([+\-×])\s*(\d+)/);
    expect(m).not.toBeNull();
    const a = Number(m![1]) || 0;
    const b = Number(m![3]) || 0;
    const ans = m![2] === '+' ? a + b : m![2] === '-' ? a - b : a * b;
    expect(ans).toBeGreaterThanOrEqual(0);
    for (const ch of String(ans)) {
      await page.getByTestId('oral-key-' + ch).click();
    }
    await expect(page.getByTestId('oral-answer')).toHaveText(String(ans));
    await page.getByTestId('oral-submit').click();
    await expect(page.getByTestId('oral-correct')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('oral-streak')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('oral-score')).toContainText('10');
    await expect(page.getByTestId('oral-pip-0')).toHaveAttribute('data-lit', '1');
    await expect(page.getByTestId('oral-pip-1')).toHaveAttribute('data-lit', '0');
    await expect(page.getByTestId('oral-pop')).toHaveText('+10');
    await expect(page.getByTestId('oral-tip')).toContainText('并网成功');
    await expect(page.getByTestId('oral-answer')).toHaveText('?');
  });

  test('口算达人 - 答错漏电：断连击、不得分，题目立刻回来找你', async ({ page }) => {
    await page.goto('/games/oral-master?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 首帧是固定预览题，挂载后才换成 seed=777 的真实题；等 data-ready 再读题面
    await expect(page.getByTestId('oral-card')).toHaveAttribute('data-ready', '1');
    const before = await page.getByTestId('oral-question').innerText();
    const m = before.match(/(\d+)\s*([+\-×])\s*(\d+)/);
    expect(m).not.toBeNull();
    const a = Number(m![1]) || 0;
    const b = Number(m![3]) || 0;
    const ans = m![2] === '+' ? a + b : m![2] === '-' ? a - b : a * b;
    for (const ch of String(ans + 1)) {
      await page.getByTestId('oral-key-' + ch).click();
    }
    await page.getByTestId('oral-submit').click();
    await expect(page.getByTestId('oral-wrong')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('oral-correct')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('oral-streak')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('oral-score')).toContainText('0');
    await expect(page.getByTestId('oral-tip')).toContainText('漏电');
    await expect(page.getByTestId('oral-tip')).toContainText('1 道错题待重做');
    await expect(page.getByTestId('oral-question')).toHaveText(before);
    await expect(page.getByTestId('oral-answer')).toHaveText('?');
    await expect(page.getByTestId('oral-pip-0')).toHaveAttribute('data-lit', '0');
  });

  test('影子测量 - 三格卷尺、标杆和树影的数字都摆好', async ({ page }) => {
    // seed 777 学徒档第一棵：标杆高 1 米、影子 1 米，大树影子 3 米 → 树高 3 米
    await page.goto('/games/shadow-measure?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('tape-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('round-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('pole')).toHaveAttribute('data-height', '1');
    await expect(page.getByTestId('pole')).toHaveAttribute('data-shadow', '1');
    await expect(page.getByTestId('tree')).toHaveAttribute('data-shadow', '3');
    await expect(page.locator('[data-testid^="card-"]')).toHaveCount(4);
    await expect(page.getByTestId('tree-slot')).toHaveAttribute('data-filled', '0');
    const prompt = await page.getByTestId('measure-prompt').innerText();
    expect(prompt).toContain('大树有多高');
    await expect(page.getByTestId('measure-result')).toHaveCount(0);
  });

  test('影子测量 - 贴错数字卡就收回一格卷尺，木牌还是空的', async ({ page }) => {
    await page.goto('/games/shadow-measure?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 第一棵正确答案是 3 米，卡 0 是 4 米，一定错
    await page.getByTestId('card-0').click();
    await page.getByTestId('tree-slot').click();

    await expect(page.getByTestId('tape-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('tree-slot')).toHaveAttribute('data-filled', '0');
    const tip = await page.getByTestId('measure-tip').innerText();
    expect(tip).toContain('不对');
  });

  test('影子测量 - 按住数字卡拖到木牌就贴上', async ({ page }) => {
    await page.goto('/games/shadow-measure?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await dragTo(page, 'card-2', 'tree-slot');

    await expect(page.getByTestId('tree-slot')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('tape-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('measure-tip')).toContainText('倍');
  });
  test('液体分层 - 三层液体与四个停靠位置都摆好', async ({ page }) => {
    // seed 777 学徒档第一杯：木块 0.6、玻璃弹珠 2.5、泡沫块 0.1
    await page.goto('/games/liquid-layers?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('drop-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('jar-count')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(3);
    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-density', '0.6');
    for (const id of ['oil-surface', 'oil-water', 'water-honey', 'bottom']) {
      await expect(page.getByTestId('slot-' + id)).toHaveAttribute('data-count', '0');
    }
    const prompt = await page.getByTestId('liquid-prompt').innerText();
    expect(prompt).toContain('蜂蜜 1.4');
    await expect(page.getByTestId('liquid-result')).toHaveCount(0);
  });

  test('液体分层 - 停错位置就漏一格滴管，物体还留在桌上', async ({ page }) => {
    await page.goto('/games/liquid-layers?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 木块 0.6 比油还轻，该停油面上；放杯底一定错
    await page.getByTestId('obj-0').click();
    await page.getByTestId('slot-bottom').click();

    await expect(page.getByTestId('drop-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('obj-0')).toHaveAttribute('data-placed', '0');
    const tip = await page.getByTestId('liquid-tip').innerText();
    expect(tip).toContain('不对');
  });

  test('液体分层 - 按住物体拖到位置上就停住', async ({ page }) => {
    await page.goto('/games/liquid-layers?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 玻璃弹珠 2.5 比蜂蜜 1.4 重，落杯底
    await page.getByTestId('liquid-layers').scrollIntoViewIfNeeded();
    await dragTo(page, 'obj-1', 'slot-bottom');

    await expect(page.getByTestId('slot-bottom')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('obj-1')).toHaveAttribute('data-placed', '1');
    await expect(page.getByTestId('drop-count')).toHaveAttribute('data-count', '3');
  });
});

/** 按住一张牌拖到另一块区域：pointerdown → 移动 → pointerup（触屏与鼠标同一套 Pointer Events） */
async function dragTo(page: Page, from: string, to: string) {
  const fromEl = page.getByTestId(from);
  const toEl = page.getByTestId(to);
  // 入场动画（fade-up / 发牌）期间元素可能还是 opacity 0 或高度 0，boundingBox 会返回 null，
  // CI 上表现为偶发「拖拽两端有一个不在屏幕上」（本机快、跑在 CI 慢机器上更容易撞上）。
  // 所以先等两端真的可见、滚进视口，再量坐标。
  await expect(fromEl).toBeVisible();
  await expect(toEl).toBeVisible();
  await fromEl.scrollIntoViewIfNeeded();
  await toEl.scrollIntoViewIfNeeded();
  // 手机视口底部压着 fixed 底部导航（z-50）：scrollIntoViewIfNeeded 只按「在视口矩形内」
  // 判断，卡片下沿落在导航后面时它不出手，起手点就点到导航图标上（浮沉实验 obj-0 曾在
  // Mobile Chrome 上拖不起来）。这里实测起手点能不能落到卡片上，被盖住就往下滚一点。
  for (let i = 0; i < 8; i++) {
    const reachable = await fromEl.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    });
    if (reachable) break;
    await page.evaluate(() => window.scrollBy(0, 60));
  }
  const a = await fromEl.boundingBox();
  const b = await toEl.boundingBox();
  if (!a || !b) throw new Error('拖拽两端有一个不在屏幕上：' + from + ' → ' + to);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test.describe('角度魔法 - 量角器', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
  });

  // 量角器是纯 canvas/SVG 指针交互，jsdom 里没有真实坐标，只能在这里验拖动：
  // 从圆心拖到 135° 方向，读数必须跟手（±6° 容差）。
  test('角度魔法 - 拖量角器指针到 135°，读数是 135°', async ({ page }) => {
    await page.goto('/games/angle-magic?seed=7');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    const dial = page.getByTestId('protractor');
    await expect(dial).toBeVisible();
    await expect(page.getByTestId('protractor-readout')).toHaveText('90°');

    const box = await dial.getByRole('img').boundingBox();
    if (!box) throw new Error('量角器不在屏幕上');
    const sx = box.width / 240;
    const sy = box.height / 132;
    const cx = box.x + 120 * sx;
    const cy = box.y + 122 * sy;
    const rad = (135 * Math.PI) / 180;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + Math.cos(rad) * 72 * sx, cy - Math.sin(rad) * 72 * sy, {
      steps: 8,
    });
    await page.mouse.up();

    const angle = Number(await page.getByTestId('protractor-readout').getAttribute('data-angle'));
    expect(Math.abs(angle - 135)).toBeLessThanOrEqual(6);

    await page.getByTestId('protractor-inc').click();
    await expect(page.getByTestId('protractor-readout')).toHaveText(angle + 1 + '°');
  });
});
test.describe('成长册', () => {
  // 成长册在 (child) 路由组里，没登录会被布局重定向到 /login，所以先登 cara/0000。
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
    await expect(page).toHaveURL(/\/home/);
  });

  test('成长册 - 台账成绩摊成卡片，最近五次画成柱，能按学科筛', async ({ page }) => {
    // 台账接口用 route 拦下来：走页面真实的「本机 ⊕ 服务端」合并链路，只把数据源固定住。
    await page.route('**/api/games/stats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stats: {
            'math-challenge': { best: 92, plays: 6, level: 3 },
            'word-match': { best: 70, plays: 2, level: 1 },
          },
          recent: { 'math-challenge': [40, 60, 92] },
        }),
      });
    });
    // 入口在游戏乐园页上，先点进去（顺便验证这条链接没写错）
    await page.goto('/games');
    await page.getByTestId('growth-entry').click();
    await expect(page).toHaveURL(/\/growth$/);
    await expect(page.getByTestId('growth-loading')).toHaveCount(0);

    const card = page.locator('[data-testid="growth-row"][data-game-id="math-challenge"]');
    await expect(card).toHaveAttribute('data-trend', 'up');
    await expect(card).toContainText('比上次高 32 分');
    await expect(card).toContainText('第 3 档');
    const bars = card.locator('[data-testid="growth-spark"] [data-filled]');
    await expect(bars).toHaveCount(5);
    // 台账只回了三次，后两格是空位
    await expect(bars.nth(2)).toHaveAttribute('data-filled', '1');
    await expect(bars.nth(4)).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('growth-played')).toHaveText(/^2\/\d+$/);

    await page.getByTestId('growth-only-played').click();
    await expect(page.getByTestId('growth-only-played')).toHaveAttribute('data-active', '1');
    await expect(page.getByTestId('growth-row')).toHaveCount(2);

    await page.getByTestId('growth-chip-数学').click();
    await expect(page.getByTestId('growth-row')).toHaveCount(1);
    await expect(card).toHaveAttribute('data-trend', 'up');
  });
});
test.describe('象棋每日一题', () => {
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
    await expect(page).toHaveURL(/\/home/);
  });

  test('每日一题 - 摆好盘面，提示扣 8 分，走错不扣', async ({ page }) => {
    // seed=12 → 12 % 12 = 0 → 题表第一道（车兵一步杀）
    await page.goto('/games/xiangqi-daily?seed=12');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await expect(page.getByTestId('xiangqi-daily')).toBeVisible();
    await expect(page.getByTestId('xq-daily-board')).toBeVisible();
    const score = page.getByTestId('xq-daily-score');
    await expect(score).toHaveAttribute('data-score', '30');
    await expect(page.getByTestId('xq-daily-tip')).toContainText('轮到红方');

    // 先走一手不成的：车平到六路（合法但打不到将），分牌不动
    await page.getByTestId('xq-cell-2-0').click();
    await page.getByTestId('xq-cell-2-5').click();
    await expect(page.getByTestId('xq-daily-tip')).not.toContainText('绝杀');
    await expect(score).toHaveAttribute('data-score', '30');

    await page.getByTestId('xq-daily-hint').click();
    await expect(page.getByTestId('xq-daily-hint-text')).toBeVisible();
    await expect(score).toHaveAttribute('data-score', '22');
    await page.getByTestId('xq-daily-reset').click();
    await expect(page.getByTestId('xq-daily-moves')).toHaveCount(0);
  });

  test('每日一题 - 车九平五一步绝杀，走法流水交给服务端判分', async ({ page }) => {
    // 交卷请求拦下来看一眼：解出后舞台会换成结算卡，所以走法要在请求里核对
    let posted: { actions?: unknown[] } | null = null;
    await page.route('**/api/games/run/finish', async (route) => {
      posted = route.request().postDataJSON() as { actions?: unknown[] };
      await route.continue();
    });

    await page.goto('/games/xiangqi-daily?seed=12');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.getByTestId('xq-cell-2-0').click();
    await page.getByTestId('xq-cell-2-4').click();

    await expect(page.getByRole('button', { name: /再玩一次/ })).toBeVisible();
    await expect(page.getByText(/历史最高分：/)).toBeVisible();
    await expect.poll(() => (posted?.actions ?? [])[0]).toEqual(['move', 2, 0, 2, 4]);
  });
});

test.describe('小游戏 - 本局复盘', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    await page.evaluate(() => localStorage.clear());
  });

  test('声调烤炉 - 结算页复盘会点名错在哪个声调', async ({ page }) => {
    // seed=2026 的八炉依次是 3,3,3,3,4,2,4,1；先在第一炉连错两次，同一标签才会聚成一条
    await page.goto('/games/tone-detective?seed=2026');
    await page.getByRole('button', { name: /开始游戏/ }).click();

    await page.locator('[data-testid="oven-1"]').click();
    await page.waitForTimeout(1300);
    await page.locator('[data-testid="oven-1"]').click();
    await page.waitForTimeout(1300);

    for (const tone of [3, 3, 3, 3, 4, 2, 4, 1]) {
      await page.locator('[data-testid="oven-' + tone + '"]').click();
      await page.waitForTimeout(900);
    }

    const recap = page.getByTestId('ga-recap');
    await expect(recap).toBeVisible({ timeout: 15000 });
    await expect(recap).toContainText('第 3 声');
    await expect(recap).toContainText('错了 2 次');
  });
});

test.describe('小游戏 - 量词快递站', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name="username"]', 'cara');
    await page.fill('input[name="password"]', '0000');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/home/);
    await page.evaluate(() => localStorage.clear());
  });

  test('量词快递站 - 首帧摆好包裹与邮戳，盖对一枚就寄出', async ({ page }) => {
    // seed=700 学徒档：第 1 件是汽车（台/条/辆/架），第 2 件是飞机
    await page.goto('/games/measure-post?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    const root = page.getByTestId('measure-post');
    await expect(root).toBeVisible();
    await expect(page.getByTestId('stamp-count')).toHaveAttribute('data-count', '3');
    await expect(page.getByTestId('parcel-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('parcel')).toHaveAttribute('data-noun', '汽车');
    await expect(page.getByTestId('order')).toContainText('汽车');
    await expect(page.getByTestId('parcel-slot')).toHaveAttribute('data-stamped', 'false');
    await expect(root.locator('[data-mw]')).toHaveCount(4);
    await expect(page.getByTestId('stamp-2')).toHaveAttribute('data-mw', '辆');

    await page.getByTestId('stamp-2').click();
    await expect(page.getByTestId('parcel-slot')).toHaveAttribute('data-stamped', 'true');
    await expect(page.getByTestId('parcel-slot')).toHaveText('辆');
    await expect(page.getByTestId('post-tip')).toContainText('一次就盖对');
    await expect(page.getByTestId('post-score')).toContainText('20');
    await expect(page.getByTestId('parcel-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('parcel')).toHaveAttribute('data-noun', '飞机', {
      timeout: 5000,
    });
    await expect(page.getByTestId('parcel-count')).toHaveAttribute('data-count', '1');
  });

  test('量词快递站 - 盖错掉一枚邮戳，之后拖正确的邮戳到包裹上能盖上', async ({ page }) => {
    await page.goto('/games/measure-post?seed=700');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('measure-post')).toBeVisible();
    await page.getByTestId('stamp-0').click(); // 「台」不是汽车的量词
    await expect(page.getByTestId('stamp-count')).toHaveAttribute('data-count', '2');
    await expect(page.getByTestId('parcel-slot')).toHaveAttribute('data-stamped', 'false');
    await expect(page.getByTestId('post-tip')).toContainText('盖错');
    await expect(page.getByTestId('parcel-count')).toHaveAttribute('data-count', '0');

    // 等这次盖错的抖动/冷却过去，再把正确的「辆」拖到包裹上
    await expect(page.getByTestId('stamp-2')).toBeEnabled({ timeout: 3000 });
    await dragTo(page, 'stamp-2', 'parcel');
    await expect(page.getByTestId('parcel-slot')).toHaveAttribute('data-stamped', 'true');
    await expect(page.getByTestId('parcel-slot')).toHaveText('辆');
    await expect(page.getByTestId('parcel')).toHaveAttribute('data-noun', '飞机', {
      timeout: 5000,
    });
    await expect(page.getByTestId('parcel-count')).toHaveAttribute('data-count', '1');
    // 拖完之后，下一件包裹的点选依然有效（不被上一次拖拽吞掉点击）
    await expect(page.getByTestId('stamp-3')).toBeEnabled();
    await page.getByTestId('stamp-3').click(); // 飞机的邮戳「架」
    await expect(page.getByTestId('parcel-slot')).toHaveAttribute('data-stamped', 'true');
    await expect(page.getByTestId('parcel-slot')).toHaveText('架');
  });

  test('火眼金睛找不同 - 侦探社舞台：两张现场照片、6 案进度与电量就位', async ({ page }) => {
    await page.goto('/games/spot-difference?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('spot-difference')).toBeVisible();
    await expect(page.getByTestId('spot-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('spot-round')).toContainText('1 / 6');
    await expect(page.getByTestId('spot-battery')).toHaveAttribute('data-count', '10');
    await expect(page.getByTestId('spot-mistakes')).toHaveAttribute('data-count', '0');
    await expect(page.locator('[data-testid^="spot-l-"]')).toHaveCount(12);
    await expect(page.locator('[data-testid^="spot-r-"]')).toHaveCount(12);
    for (let k = 0; k < 6; k += 1) {
      await expect(page.getByTestId('spot-pip-' + k)).toHaveAttribute('data-found', '0');
    }
    await expect(page.getByTestId('spot-banner')).toHaveCount(0);
    await expect(page.getByTestId('spot-tip')).toHaveCount(0);
  });

  test('火眼金睛找不同 - 点错耗 1 点电、格子抖一下，再点对就圈绿报分', async ({ page }) => {
    await page.goto('/games/spot-difference?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 第一案：不一样的是第 2 格（下标 1）
    await page.getByTestId('spot-r-2').click();
    await expect(page.getByTestId('spot-mistakes')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('spot-battery')).toHaveAttribute('data-count', '9');
    await expect(page.getByTestId('spot-r-2')).toHaveAttribute('data-shake', '1');
    await expect(page.getByTestId('spot-tip')).toContainText('一模一样');
    await expect(page.getByTestId('spot-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('spot-banner')).toHaveCount(0);

    await page.getByTestId('spot-l-1').click();
    await expect(page.getByTestId('spot-banner')).toContainText('找到了');
    await expect(page.getByTestId('spot-pop')).toContainText('+10');
    await expect(page.getByTestId('spot-l-1')).toHaveAttribute('data-found', '1');
    await expect(page.getByTestId('spot-r-1')).toHaveAttribute('data-found', '1');
    await expect(page.getByTestId('spot-tip')).toHaveCount(0);
  });

  test('火眼金睛找不同 - 1.2 秒后换下一案：进度点亮一颗、照片整张换新', async ({ page }) => {
    await page.goto('/games/spot-difference?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await page.getByTestId('spot-l-1').click();
    await expect(page.getByTestId('spot-round')).toHaveAttribute('data-count', '1', {
      timeout: 4000,
    });
    await expect(page.getByTestId('spot-pip-0')).toHaveAttribute('data-found', '1');
    await expect(page.getByTestId('spot-pip-1')).toHaveAttribute('data-found', '0');
    await expect(page.getByTestId('spot-banner')).toHaveCount(0);
    // seed 777 第二案：第 8 格（下标 7）左图是橘子、右图是四叶草
    await expect(page.getByTestId('spot-l-7')).toContainText('🍊');
    await expect(page.getByTestId('spot-r-7')).toContainText('🍀');
    await page.getByTestId('spot-l-7').click();
    await expect(page.getByTestId('spot-banner')).toContainText('第 2 案告破');
    await expect(page.getByTestId('spot-pop')).toContainText('+15');
  });

  test('拼音消消乐 - 翻翻乐牌桌：12 张牌全扣着，6 对进度与电量就位', async ({ page }) => {
    await page.goto('/games/pinyin-eliminate?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('pinyin-eliminate')).toBeVisible();
    const cards = page.locator('[data-testid^="pe-card-"]');
    await expect(cards).toHaveCount(12);
    const states = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
    expect(states).toEqual(Array(12).fill('down'));
    const faces = await cards.evaluateAll((els) => els.map((e) => e.textContent));
    expect(faces).toEqual(Array(12).fill('?'));
    await expect(page.getByTestId('pe-pairs')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('pe-pairs')).toContainText('0 / 6');
    await expect(page.getByTestId('pe-battery')).toHaveAttribute('data-count', '10');
    await expect(page.getByTestId('pe-pip-0')).toHaveAttribute('data-lit', '0');
    await expect(page.getByTestId('pe-tip')).toHaveCount(0);
  });

  test('拼音消消乐 - 翻到一对同音节：0.5 秒后转绿配对、进度点亮、加 10 分', async ({ page }) => {
    await page.goto('/games/pinyin-eliminate?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // seed 777 学徒档 0 号与 1 号牌都是 shuǐ
    await page.getByTestId('pe-card-0').click();
    await expect(page.getByTestId('pe-card-0')).toHaveAttribute('data-state', 'up');
    await expect(page.getByTestId('pe-card-0')).toContainText('shuǐ');
    await page.getByTestId('pe-card-1').click();
    await expect(page.getByTestId('pe-tip')).toContainText('配对成功');
    await expect(page.getByTestId('pe-tip')).toContainText('shuǐ');
    await expect(page.getByTestId('pe-pop')).toContainText('+10');
    await expect(page.getByTestId('pe-card-0')).toHaveAttribute('data-state', 'matched', {
      timeout: 3000,
    });
    await expect(page.getByTestId('pe-card-1')).toHaveAttribute('data-state', 'matched');
    await expect(page.getByTestId('pe-pairs')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('pe-pip-0')).toHaveAttribute('data-lit', '1');
    await expect(page.getByTestId('pe-pip-1')).toHaveAttribute('data-lit', '0');
  });

  test('拼音消消乐 - 翻错一对：抖一下耗 1 点电，0.8 秒后翻回去还能再翻', async ({ page }) => {
    await page.goto('/games/pinyin-eliminate?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    // 0 号 shuǐ 与 2 号 kǒu 不是同一个音节
    await page.getByTestId('pe-card-0').click();
    await page.getByTestId('pe-card-2').click();
    await expect(page.getByTestId('pe-card-0')).toHaveAttribute('data-shake', '1');
    await expect(page.getByTestId('pe-card-2')).toHaveAttribute('data-shake', '1');
    await expect(page.getByTestId('pe-tip')).toContainText('不是同一个音节');
    await expect(page.getByTestId('pe-battery')).toHaveAttribute('data-count', '9');
    await expect(page.getByTestId('pe-card-0')).toHaveAttribute('data-state', 'down', {
      timeout: 3000,
    });
    await expect(page.getByTestId('pe-card-2')).toHaveAttribute('data-state', 'down');
    await expect(page.getByTestId('pe-card-0')).toHaveText('?');
    await page.getByTestId('pe-card-0').click();
    await expect(page.getByTestId('pe-card-0')).toHaveAttribute('data-state', 'up');
  });
});

test.describe('小游戏 - 拨号盘与量角器', () => {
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
    await expect(page).toHaveURL(/\/home/);
  });

  /** 用 ±10 / ±1 微调按钮把量角器指针拨到目标角度（真实拖拽另有专测）。 */
  async function aimProtractor(page: Page, target: number) {
    for (let guard = 0; guard < 40; guard += 1) {
      const cur = Number(await page.getByTestId('protractor-readout').getAttribute('data-angle'));
      if (cur === target) return;
      const d = target - cur;
      const id =
        d >= 10
          ? 'protractor-inc10'
          : d <= -10
            ? 'protractor-dec10'
            : d > 0
              ? 'protractor-inc'
              : 'protractor-dec';
      await page.getByTestId(id).click();
    }
    throw new Error('量角器没有拨到 ' + target);
  }

  test('十格阵魔法屋 - 拨号盘就位：第一题来自 URL 种子、十格阵亮 7 格、四个刻度', async ({
    page,
  }) => {
    await page.goto('/games/make-ten?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('make-ten')).toBeVisible();
    await expect(page.getByTestId('mt-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('mt-round')).toContainText('第 1 题');
    await expect(page.getByTestId('mt-kind')).toHaveText('凑十法');
    await expect(page.getByTestId('mt-problem')).toHaveText('7 + ? = 10');
    await expect(page.getByTestId('mt-frame-0')).toHaveAttribute('data-filled', '7');
    await expect(page.getByTestId('mt-frame-0').locator('[data-on="1"]')).toHaveCount(7);
    await expect(page.getByTestId('machine-dial')).toBeVisible();
    await expect(page.locator('[data-testid^="dial-tick-"]')).toHaveCount(4);
    await expect(page.getByTestId('ga-battery')).toContainText('10');
    await expect(page.getByTestId('mt-feedback')).toHaveCount(0);
  });

  test('十格阵魔法屋 - 拨到 3 确认：答对了 +10、电量 10 → 9.5、换下一题且拨号盘复位', async ({
    page,
  }) => {
    await page.goto('/games/make-ten?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('mt-problem')).toHaveText('7 + ? = 10');
    // 刻度按升序排：3 4 7 8；点「拨到 3」再确认
    await page.getByRole('button', { name: '拨到 3' }).click();
    await expect(page.getByTestId('dial-value')).toHaveText('3');
    await page.getByTestId('dial-confirm').click();
    await expect(page.getByTestId('mt-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('mt-feedback')).toContainText('答对了');
    await expect(page.getByTestId('mt-pop')).toHaveText('+10');
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('mt-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('mt-problem')).toHaveText('? + 2 = 10');
    // 下一题选项 2 3 8 9，升序中间刻度是 3（拨号盘确实复位到了中间）
    await expect(page.getByTestId('dial-value')).toHaveText('3');
  });

  test('十格阵魔法屋 - 拨错到 8：报出正确答案 3、耗 1 格电、不加分', async ({ page }) => {
    await page.goto('/games/make-ten?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('mt-problem')).toHaveText('7 + ? = 10');
    await page.getByRole('button', { name: '拨到 8' }).click();
    await expect(page.getByTestId('dial-value')).toHaveText('8');
    await page.getByTestId('dial-confirm').click();
    await expect(page.getByTestId('mt-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('mt-feedback')).toContainText('正确答案是 3');
    await expect(page.getByTestId('mt-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 0');
    await expect(page.getByTestId('ga-battery')).toContainText('⚡');
    await expect(page.getByTestId('ga-battery')).not.toContainText('9.5');
    await expect(page.getByTestId('mt-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('mt-problem')).toHaveText('? + 2 = 10');
  });

  test('角度魔法 - 靶角度就位：第 1 / 5 箭、目标 60°、指针竖在 90°、电量 10', async ({ page }) => {
    await page.goto('/games/angle-magic?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('angle-magic')).toBeVisible();
    await expect(page.getByTestId('angle-target')).toHaveText('目标角度：60°');
    await expect(page.getByTestId('angle-round')).toContainText('第 1 / 5 箭');
    await expect(page.getByTestId('protractor-readout')).toHaveText('90°');
    await expect(page.getByTestId('ga-battery')).toContainText('10');
  });

  test('角度魔法 - 调到 60° 发射：差 0° 神准 +30、积分 30、进入第 2 箭指针回 90°', async ({
    page,
  }) => {
    await page.goto('/games/angle-magic?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await aimProtractor(page, 60);
    await expect(page.getByTestId('protractor-readout')).toHaveText('60°');
    await page.getByTestId('angle-shoot').click();
    await expect(page.getByTestId('angle-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('angle-feedback')).toContainText('差 0°');
    await expect(page.getByTestId('angle-feedback')).toContainText('神准');
    await expect(page.getByTestId('angle-pop')).toHaveText('+30');
    await expect(page.getByTestId('ga-score')).toContainText('积分 30');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('angle-target')).toHaveText('目标角度：90°');
    await expect(page.getByTestId('angle-round')).toContainText('第 2 / 5 箭');
    await expect(page.getByTestId('protractor-readout')).toHaveText('90°');
  });

  test('角度魔法 - 射到 100°（差 40°）：未命中不加分、耗 1 格电、换到下一箭', async ({ page }) => {
    await page.goto('/games/angle-magic?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('angle-target')).toHaveText('目标角度：60°');
    await aimProtractor(page, 100);
    await page.getByTestId('angle-shoot').click();
    await expect(page.getByTestId('angle-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('angle-feedback')).toContainText('差 40°');
    await expect(page.getByTestId('angle-feedback')).toContainText('再近一点');
    await expect(page.getByTestId('angle-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 0');
    await expect(page.getByTestId('ga-battery')).toContainText('⚡');
    await expect(page.getByTestId('ga-battery')).not.toContainText('9.5');
    await expect(page.getByTestId('angle-round')).toContainText('第 2 / 5 箭');
    await expect(page.getByTestId('angle-target')).toHaveText('目标角度：90°');
  });
});

test.describe('小游戏 - 四个机关的回显升级', () => {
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
    await expect(page).toHaveURL(/\/home/);
  });

  test('数数挑战 - 数对 9 颗星星：回显 +10，下一题换成跳数输入框', async ({ page }) => {
    await page.goto('/games/count-challenge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('count-challenge')).toBeVisible();
    await expect(page.getByTestId('cc-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('cc-round')).toContainText('第 1 / 10 题');
    await expect(page.getByTestId('cc-kind')).toHaveText('一个一个数');
    await expect(page.getByTestId('cc-prompt')).toHaveText('数一数有多少颗星星？');
    await expect(page.locator('[data-testid^="count-star-"]')).toHaveCount(9);
    await expect(page.getByTestId('cc-feedback')).toHaveCount(0);
    for (let i = 0; i < 9; i += 1) await page.getByTestId('count-star-' + i).click();
    await expect(page.getByTestId('count-total')).toHaveAttribute('data-count', '9');
    await page.getByTestId('count-confirm').click();
    await expect(page.getByTestId('cc-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('cc-feedback')).toContainText('答对了');
    await expect(page.getByTestId('cc-pop')).toHaveText('+10');
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('cc-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('cc-kind')).toHaveText('跳着数');
    await expect(page.getByTestId('cc-prompt')).toHaveText('从 1 开始，每次加 2，最后一个数是几？');
    await expect(page.getByTestId('cc-input')).toBeVisible();
  });

  test('数数挑战 - 跳数题填错 10：报出正确答案 9、扣 1 格电、不加分', async ({ page }) => {
    await page.goto('/games/count-challenge?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    for (let i = 0; i < 9; i += 1) await page.getByTestId('count-star-' + i).click();
    await page.getByTestId('count-confirm').click();
    await expect(page.getByTestId('cc-round')).toHaveAttribute('data-count', '1');
    await page.getByTestId('cc-input').fill('10');
    await page.getByTestId('cc-submit').click();
    await expect(page.getByTestId('cc-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('cc-feedback')).toContainText('正确答案是 9');
    await expect(page.getByTestId('cc-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('8.5');
    await expect(page.getByTestId('cc-round')).toHaveAttribute('data-count', '2');
  });

  test('字母冒险 - 转盘拨到 R 确认：+10，下一题 A B ? D E', async ({ page }) => {
    await page.goto('/games/letter-adventure?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('letter-adventure')).toBeVisible();
    await expect(page.getByTestId('la-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('la-round')).toContainText('第 1 / 12 题');
    await expect(page.getByTestId('la-kind')).toHaveText('大写字母');
    await expect(page.getByTestId('la-cell-2')).toHaveText('?');
    await expect(page.getByTestId('la-cell-1')).toHaveText('Q');
    await expect(page.getByTestId('wheel-current')).toHaveAttribute('data-letter', 'A');
    await page.locator('[data-testid^="wheel-letter-"][data-letter="R"]').click();
    await expect(page.getByTestId('wheel-current')).toHaveAttribute('data-letter', 'R');
    await page.getByTestId('wheel-confirm').click();
    await expect(page.getByTestId('la-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('la-feedback')).toContainText('答对了');
    await expect(page.getByTestId('la-pop')).toHaveText('+10');
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('la-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('la-cell-0')).toHaveText('A');
    await expect(page.getByTestId('la-cell-1')).toHaveText('B');
    await expect(page.getByTestId('la-cell-2')).toHaveText('?');
    await expect(page.getByTestId('wheel-current')).toHaveAttribute('data-letter', 'A');
  });

  test('字母冒险 - 拨到 Y 确认：报出正确答案 R、扣电、不加分', async ({ page }) => {
    await page.goto('/games/letter-adventure?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await page.locator('[data-testid^="wheel-letter-"][data-letter="Y"]').click();
    await page.getByTestId('wheel-confirm').click();
    await expect(page.getByTestId('la-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('la-feedback')).toContainText('正确答案是 R');
    await expect(page.getByTestId('la-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 0');
    await expect(page.getByTestId('ga-battery')).toContainText('⚡');
    await expect(page.getByTestId('ga-battery')).not.toContainText('9.5');
    await expect(page.getByTestId('la-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('la-cell-0')).toHaveText('A');
    await expect(page.getByTestId('la-cell-1')).toHaveText('B');
    await expect(page.getByTestId('la-cell-2')).toHaveText('?');
  });

  test('拼音拼拼拼 - 挑 x 和 iān 拼出 xiān：+10，下一题 b ＋ áo', async ({ page }) => {
    await page.goto('/games/pinyin-spell?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('pinyin-spell')).toBeVisible();
    await expect(page.getByTestId('ps-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('ps-kind')).toHaveText('第 1 声');
    await expect(page.getByTestId('ps-prompt')).toHaveText('x ＋ iān ＝ ?');
    await page.locator('[data-testid^="pb-init-"][data-letter="x"]').click();
    await page.locator('[data-testid^="pb-final-"][data-letter="iān"]').click();
    await expect(page.getByTestId('ps-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('ps-feedback')).toContainText('拼对了 xiān');
    await expect(page.getByTestId('ps-pop')).toHaveText('+10');
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('ps-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('ps-prompt')).toHaveText('b ＋ áo ＝ ?');
    await expect(page.getByTestId('pb-init-slot')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('pb-final-slot')).toHaveAttribute('data-filled', '0');
  });

  test('拼音拼拼拼 - 拼成 xiǎn 声调错：报出正确答案 xiān、扣 1 格电、不加分', async ({ page }) => {
    await page.goto('/games/pinyin-spell?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await page.locator('[data-testid^="pb-init-"][data-letter="x"]').click();
    await page.locator('[data-testid^="pb-final-"][data-letter="iǎn"]').click();
    await expect(page.getByTestId('ps-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('ps-feedback')).toContainText('正确答案是 xiān');
    await expect(page.getByTestId('ps-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 0');
    await expect(page.getByTestId('ga-battery')).toContainText('⚡');
    await expect(page.getByTestId('ga-battery')).not.toContainText('9.5');
    await expect(page.getByTestId('ps-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('ps-prompt')).toHaveText('b ＋ áo ＝ ?');
  });

  test('词语接龙 - 挂钩挂上「面」接出里面：+10，0.95 秒后换成画笔', async ({ page }) => {
    await page.goto('/games/word-chain?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.getByTestId('word-chain')).toBeVisible();
    await expect(page.getByTestId('wc-round')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('wc-kind')).toHaveText('接「里」');
    await expect(page.getByTestId('wc-prompt')).toHaveText('心里');
    await expect(page.getByTestId('hook-slot')).toHaveAttribute('data-filled', '0');
    await page.locator('[data-testid^="hook-char-"][data-letter="面"]').click();
    await expect(page.getByTestId('hook-slot')).toHaveAttribute('data-filled', '1');
    await expect(page.getByTestId('hook-slot')).toHaveText('面');
    await expect(page.getByTestId('wc-feedback')).toHaveAttribute('data-ok', '1');
    await expect(page.getByTestId('wc-feedback')).toContainText('接对了');
    await expect(page.getByTestId('wc-pop')).toHaveText('+10');
    await expect(page.getByTestId('ga-score')).toContainText('积分 10');
    await expect(page.getByTestId('ga-battery')).toContainText('9.5');
    await expect(page.getByTestId('wc-prompt')).toHaveText('画笔', { timeout: 3000 });
    await expect(page.getByTestId('wc-round')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('wc-feedback')).toHaveCount(0);
    await expect(page.getByTestId('hook-slot')).toHaveAttribute('data-filled', '0');
  });

  test('词语接龙 - 挂错字：报出正确接龙「里面」、扣 1 格电，换题后挂钩复位', async ({ page }) => {
    await page.goto('/games/word-chain?seed=777');
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await page.locator('[data-testid^="hook-char-"]:not([data-letter="面"])').first().click();
    await expect(page.getByTestId('wc-feedback')).toHaveAttribute('data-ok', '0');
    await expect(page.getByTestId('wc-feedback')).toContainText('正确接龙：里面');
    await expect(page.getByTestId('wc-pop')).toHaveCount(0);
    await expect(page.getByTestId('ga-score')).toContainText('积分 0');
    await expect(page.getByTestId('ga-battery')).toContainText('⚡');
    await expect(page.getByTestId('ga-battery')).not.toContainText('9.5');
    await expect(page.getByTestId('wc-prompt')).toHaveText('画笔', { timeout: 3000 });
    await expect(page.getByTestId('wc-feedback')).toHaveCount(0);
    await expect(page.getByTestId('hook-slot')).toHaveAttribute('data-filled', '0');
    await expect(page.getByTestId('wc-round')).toHaveAttribute('data-count', '1');
  });
});
