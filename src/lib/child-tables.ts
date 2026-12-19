/**
 * 含 `child_id` 的全部数据表 —— 「还原出厂设置」与「备份/导出」共用的唯一口径。
 *
 * ## 为什么单独成模块
 * 这份清单原先只写在 `src/app/api/parent/reset/route.ts` 里，而 backup 路由为了
 * 「保持同一份口径」，在**模块顶层**用 `readFileSync` 去读 reset 路由的源码再正则解析。
 * 那个做法在 `next build` 之后必然失效：webpack 会把 `import.meta.url` 烘成**构建机
 * 绝对路径**（构建产物里能搜到 `file:///Users/.../src/app/api/backup/route.ts`），而
 * `output: 'standalone'` 的产物里根本没有 `src/` 目录 —— 容器内 readFileSync 抛 ENOENT，
 * 模块加载失败，**家长点「导出备份」永远 500**。vitest 从源码目录跑，所以测试全绿，
 * 这个故障从未被测试看见过。
 *
 * 现在两边都是普通 import：常量进 bundle，生产形态与源码形态一致。
 *
 * ## 维护约定
 * **新增任何带 child_id 的表，都必须同步加进这个清单**，否则「还原出厂设置」会静默漏清、
 * 「导出备份」会静默漏导。不靠人肉记：`src/lib/reset-child-tables-guard.test.ts`
 * 会扫 schema.ts / migrations.ts 里所有含 child_id 的建表语句，漏一张 CI 就红。
 */
export const CHILD_TABLES = [
  'story_read',
  'story_quiz',
  'cert_requests',
  'module_progress',
  'child_tasks',
  'textbook_progress',
  'completions',
  'redemptions',
  'wishes',
  'moko_owned',
  'daily_checkins',
  'inventory',
  'troublemakers',
  'mistakes',
  'growth_events',
  'story_progress',
  'capture_tickets',
  'daily_practice',
  'castle_state',
  // —— 以下 4 张是后来补上的（此前漏清）——
  'learning_streak',
  'speech_scores',
  'algorithm_progress',
  'algorithm_mistakes',
  // —— 第三次漏清：push_subscriptions 的 child_id 是 NOT NULL，属彻底的孩子数据。 ——
  'push_subscriptions',
  // —— 第四次由护栏测试自动抓到（2026-10-17）：v21/v22 的两张新表。 ——
  'study_sessions',
  'coop_challenge_progress',
  // —— 第五次由护栏测试抓到：v24 的掌握度证据表。 ——
  'mastery_daily',
  // —— v29 游戏服务端台账（开局种子 + 作答流水，服务端重放判分）。 ——
  'game_runs',
  // —— v30 错题闯关题目快照（含答案，只留服务端）。 ——
  'mistake_quest_runs',
  // —— v31 学习模块闯关服务端判分台账（含答案快照，只留服务端）。 ——
  'study_quiz_runs',
  // —— v32 冒险地图层奖励领取台账（护栏测试直接抓到，补上）。 ——
  'layer_rewards',
] as const;

export type ChildTable = (typeof CHILD_TABLES)[number];
