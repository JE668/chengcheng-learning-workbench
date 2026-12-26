#!/usr/bin/env node
/**
 * 首屏 JS 预算门禁。
 *
 * ## 为什么不再只看「全部 chunk 体积之和」
 * 旧实现是 `find .next/static/chunks -name '*.js' | sum`。
 * 这个数字把**所有**懒加载 chunk（游戏、图表、动态导入的模块）都加进来，
 * 任何一个孩子可能永远不打开的模块变大，都会让门禁变红；反过来，
 * 首屏真变重 200KB、但某个懒加载模块同时变小 200KB 时，它却是绿的。
 * 它和「用户打开页面要下载多少 JS」几乎不相关。
 *
 * 现在改成两层：
 *   1. **按路由首屏**：从 Next 的 app path 清单和路由客户端引用清单中
 *      还原该路由的 page / layout chunk，对核心路由逐个设上限。这是真回归信号。
 *   2. **总量兜底**：把所有 chunk 加总，只防「代码量失控翻倍」，阈值给得宽。
 *
 * ## 口径说明
 * 用的是 **uncompressed** 字节（Next 自己给出的口径），不是传输字节。
 * 它不是一个绝对性能指标，而是一条**棘轮**：只允许相对基线小幅波动，
 * 不允许悄悄变大。压缩后大小的相对变化与它基本同向。
 *
 * ## 失败策略
 * - 构建清单缺失 → 失败（fail-closed）。旧脚本在没有任何 chunk 时会算出 0 并通过，
 *   构建产物路径一变就等于门禁消失。
 * - 预算里登记的路由没出现在产物里 → 失败（路由被删/改名要显式改预算）。
 * - 清单引用的 chunk 不存在 → 失败（不把坏产物当成 0 字节）。
 * - 任何路由超预算 → 失败，并打印超出的路由与差额。
 *
 * 基线更新：确认增长是功能需要后，改 ROUTE_BUDGET_KB / STUDY_BUDGET_KB，
 * 并在提交信息里写明原因。
 *
 * Next 16 的 `route-bundle-stats.json` 只在 Turbopack 构建时写入；本项目
 * 使用 `next build --webpack`。因此这里直接读取 webpack 清单，既不会依赖
 * 诊断文件，也不会误读上一次构建留下的陈旧统计。
 */
import { statSync } from 'node:fs';
import { collectRouteStats, evaluateBudgets, walkJsFiles } from './perf-budget-lib.mjs';

const CHUNKS_DIR = '.next/static/chunks';

/**
 * 核心路由首屏预算（KB，uncompressed）。
 * 2026-11-09 笔顺数据外置后重测 + 约 4% 余量，向上取整。
 */
const ROUTE_BUDGET_KB = {
  '/': 570,
  // 毛毡系统层：标题/空态/错误页/加载页走公共 chunk，/home 实测 771KB（2026-12-24）
  '/home': 775,
  // 2026-12-24 全站毛毡迁移：共享 CSS 增加约 4KB（暖棕任意值工具类）。
  // 实测 /daily-practice 675.4、/castle 785.x、/study/mistake-quest 788、/growth 797，按实测 +4KB 留余量。
  '/daily-practice': 679,
  '/castle': 790,
  '/login': 585,
  '/mistakes': 600,
  // 游戏页 2026-12-15 起把 16 个游戏组件改成按需懒加载：page chunk 74.9KB → 12.7KB，
  // 首屏（修正采集器漏算 page chunk 之后）663.6KB → 605.5KB。预算按改动后 +4% 设定。
  // 若有人把游戏改回静态 import，/games/[game] 会回到 ~664KB，超过 630KB 直接红。
  // 2026-12-20 乐园首页 2.0：服务端横幅收成两列宫格，加了客户端搜索/筛选/今天先练这个/没玩过/接着玩柱条，
  // 今日三关入口（QuestEntry）挂载后读本地进度。实测首屏 622KB，按 +4% 余量取整 630KB。
  '/games': 630,
  '/games/[game]': 640,
  // 错题闯关（2026-12-16 新增）：除学习页的公共壳外还带 MokoCoach/moko-bond/ga-hook
  // （萌可教练 + 电量/连击），实测 745KB —— 与 /home 740、/castle 750 同一档。
  // 预算按实测 +4% 取整：775KB。
  '/study/mistake-quest': 792,
  // 成长册（2026-12-19 新增）：客户端组件读 localStorage + /api/games/stats，
  // 但公共壳与 /games 同源，实测 747KB —— 与 /home 748、/castle 758 同一档。
  // 预算按实测 +4% 取整：780KB。
  '/growth': 800,
};

/** 学习 Hub 与三科页共用同一套大体积模块（实测 1697~1703）。 */
const STUDY_BUDGET_KB = 625;
const STUDY_ROUTES = ['/study', '/study/chinese', '/study/math', '/study/english'];

/**
 * 所有 chunk 之和的兜底（2026-11-09 外置后重测）。
 * 2026-12-15 萌可伙伴系统（MokoCoach / moko-bond / ga-pulse）新增约 21KB，
 * 3499KB 已贴到 3500KB 上限，按「功能需要」上调到 3600KB 留出余量。
 *
 * 2026-12-19 上调到 3800KB：每日一练机关层（五种机关 + 机关复盘）与 /games
 * 47 个游戏的 GA 化持续加代码，实测 3599KB 已顶到 3600KB 上限，连新增一个
 * 小组件都会红。这仍是「代码量失控」的兜底，不是首屏指标 —— 真正的首屏
 * 回归由上面的 ROUTE_BUDGET_KB 守（本轮未动，`/daily-practice` 647/660、
 * `/games/[game]` 仍按懒加载后的实测口径）。
 * 2026-12-20 上调到 3900KB：复盘标签铺到 15 个游戏、?focus= 练习局、成长册「这周最该练的 3 类」（game-focus / game-tags-log / WeeklyFocus）之后实测 3768KB，离 3800KB 只剩 32KB，再补一张卡片就会红。同样是代码量兜底，首屏仍由 ROUTE_BUDGET_KB 守。
 * 2026-12-24 上调到 4600KB：/games/adventure 3D 萌可浮岛第一版（three@0.187 + OrbitControls +
 * lowpoly-kit，全部在 adventure 路由的懒加载 chunk 里，不进任何核心路由首屏 —— 实测 /games/[game]
 * 633/640、/home 770/770 等全部未变）。three 单文件就压出 ~600KB 未压缩体积，实测 4434KB，给到 4600KB。
 * 2026-12-26 上调到 4700KB：期末冲刺题库扩容（基础 170→251 题、新增提升题池 126 题，共 377 题，
 * 数学/语文两科 20 关均拆出「基础 / 提升」两档）后实测 4618KB，超出 4600KB 兜底 18KB。
 * 增长全部来自 /final-review 路由自己的 chunk，14 条核心路由首屏实测均未变化且全部在预算内，
 * 这里只按「功能需要」给总量兜底留出余量（4618 → 4700，约 1.8%）。
 */
const TOTAL_BUDGET_KB = 4700;
// 2026-12-20 TTS 升级 P0：speak.ts 引入拼音单音节音素库（pinyin-bank.json 键表 7KB + 汉字读音表 12.7KB，
// 随公共 chunk 进首屏）以换取拼音发音准确。实测 /home 768、/daily-practice 667、/castle 778、/games/[game] 632、
// /study/mistake-quest 781、/growth 791，对应六条首屏预算上调 10~15KB（760→770、660→675、770→785、
// 630→640、775→785、780→795），其余路由未动。

function fail(lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

const chunkFiles = walkJsFiles(CHUNKS_DIR);
if (chunkFiles.length === 0) {
  fail([`❌ ${CHUNKS_DIR} 下一个 JS chunk 都没有，构建产物不完整，按 fail-closed 判失败。`]);
}
const totalKb = chunkFiles.reduce((sum, filePath) => sum + statSync(filePath).size, 0) / 1024;

const budgets = { ...ROUTE_BUDGET_KB };
for (const route of STUDY_ROUTES) budgets[route] = STUDY_BUDGET_KB;

let result;
try {
  const stats = collectRouteStats({
    distDir: '.next',
    routes: Object.keys(budgets),
  });
  result = evaluateBudgets({
    stats,
    budgets,
    totalKb,
    totalBudgetKb: TOTAL_BUDGET_KB,
  });
} catch (error) {
  fail([
    `❌ 性能预算无法计算：${error instanceof Error ? error.message : String(error)}`,
    '   按 fail-closed 处理，不把缺失或损坏的构建清单当成通过。',
  ]);
}

console.log('核心路由首屏 JS（uncompressed）：');
console.log('  route'.padEnd(22) + 'actual'.padStart(9) + 'budget'.padStart(9) + '  headroom');
for (const r of result.rows) {
  const mark = r.kb > r.budgetKb ? '❌' : '✅';
  console.log(
    `  ${r.route.padEnd(20)}${r.kb.toFixed(0).padStart(7)}KB${r.budgetKb.toFixed(0).padStart(7)}KB  ` +
      `${(r.budgetKb - r.kb).toFixed(0).padStart(5)}KB ${mark}`
  );
}
console.log(
  `\n全部 chunk 合计：${totalKb.toFixed(0)}KB / ${TOTAL_BUDGET_KB}KB ` +
    `(${chunkFiles.length} 个文件，仅兜底，不代表首屏)`
);

const problems = [];
if (result.missing.length) {
  problems.push(
    ...result.missing.map(
      (item) => `❌ 预算登记的路由在产物中缺失：${item.route}（预算 ${item.budgetKb}KB）`
    )
  );
}
if (result.over.length) {
  problems.push(
    ...result.over.map(
      (o) =>
        `❌ ${o.route} 首屏超预算 ${o.delta.toFixed(0)}KB（${o.kb.toFixed(0)} > ${o.budgetKb}KB）`
    )
  );
}
if (result.totalOverKb > 0) {
  problems.push(
    `❌ chunk 总量超兜底预算 ${result.totalOverKb.toFixed(0)}KB` +
      `（${totalKb.toFixed(0)} > ${TOTAL_BUDGET_KB}KB）`
  );
}

if (problems.length) {
  console.error('\n' + problems.join('\n'));
  console.error(
    '\n确实需要变大时，改 scripts/check-perf-budget.mjs 的预算并在提交信息里写明原因。'
  );
  process.exit(1);
}

console.log('\n✅ 首屏 JS 预算通过');
