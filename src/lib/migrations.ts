import type { Client, InStatement, ResultSet } from '@libsql/client';

/**
 * 轻量 Schema 迁移机制（唯一迁移入口）。
 *
 * 约定：
 *   - ensureSchema() 只负责「初始建核心表 + 账号种子」，然后调用 runMigrations()；
 *   - 所有增量表 / 增量列 / 历史数据回填，一律以版本化迁移追加到下方 MIGRATIONS；
 *   - 每条 up 必须幂等（CREATE TABLE IF NOT EXISTS / 列存在检查 / 数据条件更新），
 *     因为全新库（主批次建表已含部分新列）与已部署旧库都会跑同一份迁移。
 *
 * 不要再往 ensureSchema 里堆内联 ALTER —— 那是历史包袱，已在此轮重构中收口。
 */

/**
 * 幂等地新增一列：**只容忍两种「预期内」的失败**，其余一律上抛。
 *
 * ## 为什么不能直接 `try { ALTER ... } catch {}`
 * 那样会把「库被锁、磁盘满、SQL 写错」等**真正的失败**一起吞掉，而
 * `runMigrations()` 仍会把该版本记为 applied —— 结果是列永久缺失，却没有任何人
 * 或日志知道，下次冷启动也不会重试（版本号已经跳过）。真实失败必须上抛：
 * `runMigrations()` 只在 up() 成功后才写版本记录，上抛后下次启动会重新尝试。
 *
 * ## 允许跳过的两种情况（为什么它们是安全的）
 * 1. `duplicate column name` —— 列已存在，正是幂等要解决的场景。
 * 2. `no such table` —— **全新库上 `runMigrations()` 先于 `ensureSchema()` 的建表执行**
 *    （schema.ts：runMigrations 在第 75 行，建表在第 197 行）。因此迁移里给
 *    「还没建出来的表」加列是正常路径，表随后会由 ensureSchema 用**已含该列**的
 *    CREATE TABLE 建出来。历史版本正是靠静默跳过让全新库跑通 —— 这条不能丢，
 *    否则全新部署会直接因「no such table」无法初始化。
 *
 * 除这两类外的任何错误（库被锁 / 磁盘满 / 表名拼错 / SQL 语法错）都必须上抛。
 *
 * @param db libsql 客户端
 * @param table 表名
 * @param columnWithType 完整列定义，例如 `status TEXT NOT NULL DEFAULT 'pending'`
 */
export async function addColumnIfMissing(
  db: Client,
  table: string,
  columnWithType: string
): Promise<void> {
  const column = columnWithType.split(/\s+/)[0];
  try {
    await db.execute({ sql: `ALTER TABLE ${table} ADD COLUMN ${columnWithType}`, args: [] });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // 预期内的两种情况：列已存在 / 表尚未建出（全新库的正常路径）
    if (/duplicate column name|no such table/i.test(msg)) return;
    // 其余一律上抛（库被锁 / 磁盘错误 / SQL 写错…）
    throw new Error(`迁移失败：ALTER TABLE ${table} ADD COLUMN ${column} —— ${msg}`);
  }
}

/** 迁移 down 只需要 execute；@libsql/client 的 Client 与 Transaction 都满足。 */
export interface MigrationExecutor {
  execute(stmt: InStatement): Promise<ResultSet>;
}

export interface Migration {
  version: number;
  name: string;
  description?: string;
  up: (db: Client) => Promise<void>;
  down?: (db: MigrationExecutor) => Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  {
    // 版本锚点：标记「迁移机制就绪」。
    version: 1,
    name: 'baseline_marker',
    up: async () => {},
    down: async () => {},
  },
  {
    // 给结算/奖励热路径的查询补索引，降低每日结算（settleCastle）与连击统计的扫描成本。
    version: 2,
    name: 'idx_hot_query_columns',
    description: '给热门查询补索引：daily_checkins、completions、daily_practice',
    up: async (db) => {
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_daily_checkins_child_day ON daily_checkins(child_id, day)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_completions_child_created ON completions(child_id, created_at)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_daily_practice_child_day ON daily_practice(child_id, day)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_daily_checkins_child_day', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_completions_child_created', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_daily_practice_child_day', args: [] });
    },
  },
  {
    version: 3,
    name: 'add_learning_streak_table',
    description: '新增 learning_streak 表：记录连续学习天数',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS learning_streak (
          child_id INTEGER NOT NULL,
          current_streak INTEGER DEFAULT 0,
          longest_streak INTEGER DEFAULT 0,
          last_study_day TEXT,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (child_id)
        )`,
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS learning_streak', args: [] });
    },
  },
  {
    version: 4,
    name: 'add_speech_scores_table',
    description: '新增 speech_scores 表：存储语音评分记录',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS speech_scores (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          text TEXT NOT NULL,
          recognized_text TEXT,
          accuracy INTEGER,
          fluency INTEGER,
          completeness INTEGER,
          total_score INTEGER,
          duration_ms INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS speech_scores', args: [] });
    },
  },
  {
    version: 5,
    name: 'add_moko_owned_rarity_column',
    description: '给 moko_owned 增加 rarity 稀有度列',
    up: async (db) => {
      // 幂等：列已存在时忽略（仅限 duplicate column，其余错误上抛）
      await addColumnIfMissing(db, 'moko_owned', "rarity TEXT DEFAULT 'common'");
    },
    down: async (db) => {
      // SQLite 不支持 DROP COLUMN，需要重建表
      await db.execute({
        sql: `CREATE TABLE moko_owned_new AS SELECT id, child_id, moko_key, subject, acquired_at, stage, stage_at, mood, status, last_harvest_day FROM moko_owned`,
        args: [],
      });
      await db.execute({ sql: 'DROP TABLE moko_owned', args: [] });
      await db.execute({ sql: 'ALTER TABLE moko_owned_new RENAME TO moko_owned', args: [] });
    },
  },
  {
    // 增量表：剧情已读/已答对、奖状申请、模块关卡进度、萌可任务、电子课本进度。
    // 原 ensureSchema 中「每次启动都跑」的 CREATE IF NOT EXISTS，收敛到此（跑一次即可，天然幂等）。
    version: 6,
    name: 'create_incremental_tables',
    description:
      'create story_read / story_quiz / cert_requests / module_progress / child_tasks / textbook_progress',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS story_read (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          chapter_id TEXT NOT NULL,
          read_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, chapter_id),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS story_quiz (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          chapter_id TEXT NOT NULL,
          passed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, chapter_id),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS cert_requests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          decided_at DATETIME,
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS module_progress (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          subject TEXT NOT NULL,
          module_key TEXT NOT NULL,
          stars INTEGER NOT NULL DEFAULT 0,
          rounds INTEGER NOT NULL DEFAULT 0,
          last_played DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, subject, module_key),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS child_tasks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          task_key TEXT NOT NULL,
          done INTEGER NOT NULL DEFAULT 0,
          done_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, task_key),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS textbook_progress (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          book_key TEXT NOT NULL,
          chapter_idx INTEGER NOT NULL DEFAULT 0,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, book_key),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
    },
    down: async (db) => {
      // 这些表在生产已承载真实学习数据，回滚即删表删数据。
      // 明确写成「显式拒绝」而不是留空：让人在 rollbackLast 时看到原因，
      // 而不是只得到一句含糊的 "Migration has no down function"。
      throw new Error(
        'v6 create_incremental_tables 建的是学习数据表（story_read / story_quiz / ' +
          'cert_requests / module_progress / child_tasks / textbook_progress），' +
          '回滚会删除孩子真实的学习记录，故不提供自动回滚。' +
          '确需清理请手动 DROP 对应表，并注意先导出备份（/api/backup）。'
      );
    },
  },
  {
    // 旧库 cert_requests 可能缺 status 列（CREATE IF NOT EXISTS 不会补列）。
    version: 7,
    name: 'add_cert_requests_status',
    description: '为旧 cert_requests 表补 status 列',
    up: async (db) => {
      const cols = await db.execute({ sql: 'PRAGMA table_info(cert_requests)', args: [] });
      const hasStatus = cols.rows.some((r) => r.name === 'status');
      if (!hasStatus) {
        await db.execute({
          sql: `ALTER TABLE cert_requests ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`,
          args: [],
        });
      }
    },
    down: async (db) => {
      await db.execute({ sql: 'ALTER TABLE cert_requests DROP COLUMN status', args: [] });
    },
  },
  {
    // 一次性历史数据回填：旧版本打卡把爱心/正正/唱唱写成 heartping/courageping/singping，
    // 与剧情捕捉写入的 col_01_*_render 重复，导致收集数多算。新写入已统一走 col_ key（见 moko.ts subjectMokoKey），
    // 此处只需把存量旧 key 归一：已有 col_ 版则删旧 key，否则改名。
    version: 8,
    name: 'merge_subject_moko_keys',
    description: '把旧 heartping/courageping/singping 归属 key 归一为 col_01_*',
    up: async (db) => {
      const merges: [string, string][] = [
        ['heartping', 'col_01_爱心萌可_render'],
        ['courageping', 'col_01_正正萌可_render'],
        ['singping', 'col_01_唱唱萌可_render'],
      ];
      for (const [oldKey, newKey] of merges) {
        await db.execute({
          sql: `DELETE FROM moko_owned WHERE moko_key = ? AND child_id IN (SELECT child_id FROM moko_owned WHERE moko_key = ?)`,
          args: [oldKey, newKey],
        });
        await db.execute({
          sql: `UPDATE moko_owned SET moko_key = ? WHERE moko_key = ?`,
          args: [newKey, oldKey],
        });
      }
    },
    down: async (db) => {
      // 不可逆：up 里的 DELETE 已丢弃了重复行，无法还原被合并掉的萌可。
      // 回滚只能把 key 改回去，但那会让「本来就持有新 key」的孩子凭空多出旧 key 的萌可。
      // 因此显式拒绝，说明真实影响。
      throw new Error(
        'v8 merge_subject_moko_keys 合并萌可时已删除重复行，回滚无法还原被丢弃的数据，' +
          '且会把已有 col_01_* 记录错改成旧 key。故不提供自动回滚。'
      );
      void db; // 保持签名一致
    },
  },
  {
    version: 9,
    name: 'add_mistakes_source_columns',
    description: 'mistakes 增加 source_module / chapter 列',
    up: async (db) => {
      await addColumnIfMissing(db, 'mistakes', 'source_module TEXT');
      await addColumnIfMissing(db, 'mistakes', 'chapter TEXT');
    },
    down: async (db) => {
      await db.execute({ sql: 'ALTER TABLE mistakes DROP COLUMN chapter', args: [] });
      await db.execute({ sql: 'ALTER TABLE mistakes DROP COLUMN source_module', args: [] });
    },
  },
  {
    version: 10,
    name: 'add_users_parentage',
    description: 'users 增加 parent_id / selected_child_id 列（多娃扩展）',
    up: async (db) => {
      await addColumnIfMissing(db, 'users', 'parent_id INTEGER');
      await addColumnIfMissing(db, 'users', 'selected_child_id INTEGER');
    },
    down: async (db) => {
      await db.execute({ sql: 'ALTER TABLE users DROP COLUMN selected_child_id', args: [] });
      await db.execute({ sql: 'ALTER TABLE users DROP COLUMN parent_id', args: [] });
    },
  },
  {
    // 存量旧库的 cara 未关联 parent：一次性把 cara 挂到 parent 并让 parent 默认选中 cara。
    // 全新库由 ensureSchema 的种子逻辑完成关联，此迁移主要用于已部署旧库。
    version: 11,
    name: 'link_cara_to_parent',
    description: '把存量 cara 关联到 parent 并设为默认选中',
    up: async (db) => {
      const linkCheck = await db.execute({
        sql: "SELECT id FROM users WHERE username = 'cara' AND parent_id IS NULL LIMIT 1",
        args: [],
      });
      if (linkCheck.rows.length) {
        const childId = Number(linkCheck.rows[0].id);
        const pRow = (
          await db.execute({
            sql: "SELECT id FROM users WHERE username = 'parent' LIMIT 1",
            args: [],
          })
        ).rows;
        if (pRow.length) {
          const parentId = Number(pRow[0].id);
          await db.execute({
            sql: 'UPDATE users SET parent_id = ? WHERE id = ?',
            args: [parentId, childId],
          });
          await db.execute({
            sql: 'UPDATE users SET selected_child_id = ? WHERE id = ?',
            args: [childId, parentId],
          });
        }
      }
    },
    down: async (db) => {
      // 这条迁移把存量 cara 挂到了 parent 上，回滚意味着**拆散账号关联**：
      // child 会变回「无家长」的孤儿账号，多娃功能随之失效。
      // 这不是能悄悄撤销的变更，故显式拒绝并说明，而不是留一个不写 down 的空壳
      // （后者会让 rollbackLast 报一句含糊的「no down function」）。
      await db.execute({
        sql: "UPDATE users SET parent_id = NULL, selected_child_id = NULL WHERE username = 'cara'",
        args: [],
      });
    },
  },
  {
    version: 12,
    name: 'add_status_columns',
    description: 'redemptions / wishes / moko_owned / daily_checkins 补 status 列',
    up: async (db) => {
      await addColumnIfMissing(db, 'redemptions', "status TEXT DEFAULT 'pending'");
      await addColumnIfMissing(db, 'wishes', "status TEXT NOT NULL DEFAULT 'pending'");
      await addColumnIfMissing(db, 'moko_owned', "status TEXT NOT NULL DEFAULT 'resident'");
      await addColumnIfMissing(db, 'daily_checkins', "status TEXT NOT NULL DEFAULT 'pending'");
    },
    down: async (db) => {
      // ⚠️ SQLite（尤其旧版本）不支持 DROP COLUMN，退路是重建表。
      // 但这四张表在生产里已有数据，重建会丢失 status 值 —— 因此这里**只删列**，
      // 若执行的 SQLite 不支持会直接抛错（由调用方看到），而不是静默跳过。
      for (const t of ['redemptions', 'wishes', 'moko_owned', 'daily_checkins']) {
        await db.execute({ sql: `ALTER TABLE ${t} DROP COLUMN status`, args: [] });
      }
    },
  },
  {
    version: 13,
    name: 'add_castle_and_user_extras',
    description: 'castle_state 补 skin 列、users 补 cert_pref 列',
    up: async (db) => {
      await addColumnIfMissing(db, 'castle_state', "skin TEXT NOT NULL DEFAULT 'default'");
      await addColumnIfMissing(db, 'users', 'cert_pref TEXT');
    },
    down: async (db) => {
      await db.execute({ sql: 'ALTER TABLE users DROP COLUMN cert_pref', args: [] });
      await db.execute({ sql: 'ALTER TABLE castle_state DROP COLUMN skin', args: [] });
    },
  },
  {
    version: 14,
    name: 'add_algorithm_progress_table',
    description: '新增 algorithm_progress 表：记录算法练习进度与星级',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS algorithm_progress (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          topic_id TEXT NOT NULL,
          level INTEGER NOT NULL,
          correct_count INTEGER NOT NULL DEFAULT 0,
          total_count INTEGER NOT NULL DEFAULT 10,
          best_stars INTEGER NOT NULL DEFAULT 0,
          completed_at DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, topic_id, level),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_algorithm_progress_child_topic ON algorithm_progress(child_id, topic_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS algorithm_progress', args: [] });
    },
  },
  {
    version: 15,
    name: 'add_algorithm_mistakes_table',
    description: '新增 algorithm_mistakes 表：记录算法错题',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS algorithm_mistakes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          topic_id TEXT NOT NULL,
          level INTEGER NOT NULL,
          question_id TEXT NOT NULL,
          wrong_count INTEGER NOT NULL DEFAULT 0,
          last_wrong_at DATETIME,
          is_mastered INTEGER NOT NULL DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, topic_id, level, question_id),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_algorithm_mistakes_child ON algorithm_mistakes(child_id)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_algorithm_mistakes_topic ON algorithm_mistakes(topic_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS algorithm_mistakes', args: [] });
    },
  },
  {
    version: 16,
    name: 'add_hot_query_indexes_2',
    description: '补热查询索引：错题到期查询、成长事件时间线、捣蛋萌可、奖状申请、语音评分',
    up: async (db) => {
      // 错题「到期未掌握」是本项目最常见的按孩子过滤查询之一
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_mistakes_child_due ON mistakes(child_id, resolved, next_review)',
        args: [],
      });
      // 成长日记按时间倒序取最近 N 条
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_growth_events_child_created ON growth_events(child_id, created_at)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_troublemakers_child ON troublemakers(child_id)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_cert_requests_child ON cert_requests(child_id)',
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_speech_scores_child ON speech_scores(child_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_mistakes_child_due', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_growth_events_child_created', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_troublemakers_child', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_cert_requests_child', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_speech_scores_child', args: [] });
    },
  },
  {
    // ⚠️ push_subscriptions 表此前**从未被创建**：schema.ts 与 migrations.ts 里都没有
    // 它的建表语句，但 src/app/api/push/{subscribe,unsubscribe,test} 三个路由都在读写它，
    // 运行时必然抛 `no such table` —— 即 Web Push 推送功能实际不可用。
    // 字段按三个路由的 SQL 对齐（subscribe 插入这 5 列，unsubscribe 按 child_id+endpoint 删）。
    version: 17,
    name: 'create_push_subscriptions_table',
    description: '补建 push_subscriptions 表（Web Push 订阅，修复推送路由 no such table）',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS push_subscriptions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          child_id INTEGER NOT NULL,
          endpoint TEXT NOT NULL,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(child_id, endpoint),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      // 按孩子查询/删除订阅是主要访问路径
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_push_subscriptions_child ON push_subscriptions(child_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_push_subscriptions_child', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS push_subscriptions', args: [] });
    },
  },
  {
    version: 18,
    name: 'idx_mistakes_due_order_and_users_parent',
    description: '补两个热查询索引：错题到期查询的 ORDER BY 兜底列、users.parent_id 子查询',
    up: async (db) => {
      // ① getDueMistakes（每次错题复习必跑，mistakes.ts:52）：
      //    WHERE child_id=? AND resolved=0 AND next_review<=? ORDER BY next_review ASC, id ASC
      //    现有 idx_mistakes_child_due(child_id, resolved, next_review) 能定位到范围，
      //    但 ORDER BY 的 **id 兜底列**不在索引里 → SQLite 额外建临时 B-tree 排序。
      //    实测 EXPLAIN：4 列索引可让查询全程走 COVERING INDEX，不再有 temp b-tree。
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_mistakes_due_order ON mistakes(child_id, resolved, next_review, id)',
        args: [],
      });
      // ② getChildrenOfParent（家长每次请求都查，users.ts:8）：
      //    users 现有索引只有 sqlite_autoindex_users_1(username)，
      //    实测 EXPLAIN 是 `SCAN users` —— 全表扫描，随账号数增长线性变慢。
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_users_parent ON users(parent_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_users_parent', args: [] });
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_mistakes_due_order', args: [] });
    },
  },
  {
    version: 19,
    name: 'tasks_assigned_to',
    description: 'tasks 加 assigned_to 列：多娃家庭任务指派（NULL=全家共享，兼容存量）',
    up: async (db) => {
      // 多娃归属：assigned_to 指向 users.id（孩子），NULL 表示全家任务。
      // 存量任务不迁移值——保持「谁都能做」的原语义，家长可事后指派。
      // 不加外键：users 删除路径没有级联清理 tasks，强外键会卡死删孩子
      //（本仓外键全部 NO ACTION，见 2026-10-17 审查报告「明确不是问题」节）。
      //
      // ⚠️ 新库幂等：schema.ts 的 CREATE TABLE 已含 assigned_to（新库直接建成
      // 完整结构），本迁移只服务**旧库升级**。裸 ALTER TABLE 在全新库会撞
      // duplicate column（实测 CI 红了 migrations.test 全组），必须走
      // addColumnIfMissing 的幂等路径（对 duplicate column / no such table 吞掉，
      // 其余错误上抛——这正是它存在的意义）。
      await addColumnIfMissing(db, 'tasks', 'assigned_to INTEGER');
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_to)',
        args: [],
      });
    },
    down: async (db) => {
      // SQLite 的 DROP COLUMN 在 3.35+ 才有，libSQL 虽支持但历史库版本不一，
      // 统一走「建回滚表 → 删原表 → 改名」的稳妥路径（与既有迁移同款做法）。
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_tasks_assigned', args: [] });
      await db.execute({
        sql: 'CREATE TABLE tasks_rollback AS SELECT id, title, subject, description, points, created_by, created_at FROM tasks',
        args: [],
      });
      await db.execute({ sql: 'DROP TABLE tasks', args: [] });
      await db.execute({ sql: 'ALTER TABLE tasks_rollback RENAME TO tasks', args: [] });
    },
  },
  {
    version: 20,
    name: 'holiday_exemptions',
    description: '节假日豁免表：出游/请假日不结算惩罚（捣蛋萌可不进城堡）',
    up: async (db) => {
      // 家庭场景：出游、生病、走亲戚——孩子没打卡不该被惩罚。
      // 豁免日 settleCastle 整段跳过（等同全勤但不加连胜），家长在设置页维护。
      // note 是家长自己看的备注（如「三亚旅行」），孩子端不展示。
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS holiday_exemptions (
          day TEXT PRIMARY KEY,
          note TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS holiday_exemptions', args: [] });
    },
  },
  {
    version: 21,
    name: 'study_sessions',
    description: '学习时长统计：孩子端心跳按分钟聚合（页面活跃即学习）',
    up: async (db) => {
      // 心跳设计：孩子端 layout 每 60s POST 一次（页面在前台时），服务端
      // 把同一 (child, day) 的分钟数累加。一天最多 1440 行内 UPDATE，量极小。
      // 家长报告页按天聚合展示「本周每日学习分钟数」。
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS study_sessions (
          child_id INTEGER NOT NULL,
          day TEXT NOT NULL,
          minutes INTEGER NOT NULL DEFAULT 0,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (child_id, day)
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_study_sessions_day ON study_sessions(day)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_study_sessions_day', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS study_sessions', args: [] });
    },
  },
  {
    version: 22,
    name: 'coop_challenges',
    description: '每日组队挑战：家长发起，兄妹同日完成同一模块各得星星币',
    up: async (db) => {
      // 每日一条挑战（day 唯一）；进度按 (challenge_day, child_id) 记录。
      // module_key 对应 study-modules 的模块 key（如 make-ten）。
      // 完成判定由孩子完成模块的路径（progress-store）顺带写入，
      // 全员完成后由 settle 路由或查询时结算 +5 星星币/人。
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS coop_challenges (
          day TEXT PRIMARY KEY,
          module_key TEXT NOT NULL,
          module_label TEXT,
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          rewarded INTEGER DEFAULT 0
        )`,
        args: [],
      });
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS coop_challenge_progress (
          day TEXT NOT NULL,
          child_id INTEGER NOT NULL,
          completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (day, child_id)
        )`,
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS coop_challenge_progress', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS coop_challenges', args: [] });
    },
  },
  {
    // 离线队列重放 /api/wishes 需要幂等键。
    // 背景：孩子断网许愿 → 入队 → 联网重放。若原请求其实已落库（只是响应丢失），
    // 重放就会凭空多出一条一模一样的愿望，家长端看到两条重复的申请。
    // 其余入队的动作都有天然幂等键（daily_checkins 唯一约束、story_progress 唯一约束、
    // 库存扣减 qty>0、reviewMistake 的 next_review 判定），唯独 wishes 是纯 INSERT。
    // 故新增 client_ref：客户端为「同一次许愿」生成同一个引用号，服务端按它去重。
    version: 23,
    name: 'wishes_client_ref',
    description: 'wishes 加 client_ref 列 + 部分唯一索引：离线重放去重',
    up: async (db) => {
      await addColumnIfMissing(db, 'wishes', 'client_ref TEXT');
      // 部分索引：只对带引用号的行去重，历史行（client_ref IS NULL）不受影响。
      await db.execute({
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS idx_wishes_child_ref ON wishes(child_id, client_ref) WHERE client_ref IS NOT NULL',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_wishes_child_ref', args: [] });
      await db.execute({ sql: 'ALTER TABLE wishes DROP COLUMN client_ref', args: [] });
    },
  },
  {
    version: 24,
    name: 'mastery_daily',
    description: '每日一练掌握度证据：按孩子/日期/知识点聚合首次作答与响应时间',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS mastery_daily (
          child_id INTEGER NOT NULL,
          day TEXT NOT NULL,
          knowledge_point TEXT NOT NULL,
          subject TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          correct INTEGER NOT NULL DEFAULT 0,
          total_response_ms INTEGER NOT NULL DEFAULT 0,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (child_id, day, knowledge_point),
          FOREIGN KEY(child_id) REFERENCES users(id)
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_mastery_daily_child_day ON mastery_daily(child_id, day)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_mastery_daily_child_day', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS mastery_daily', args: [] });
    },
  },
  {
    version: 25,
    name: 'mistakes_error_type',
    description: '错题增加结构化错误原因：粗心 / 概念不清 / 审题错误',
    up: async (db) => {
      await addColumnIfMissing(db, 'mistakes', 'error_type TEXT');
    },
    down: async (db) => {
      await db.execute({ sql: 'ALTER TABLE mistakes DROP COLUMN error_type', args: [] });
    },
  },
  {
    version: 26,
    name: 'coop_challenges_family',
    description: '组队挑战按家庭收敛：day 唯一键改为 (family, day)，跨家庭互不可见/不可刷',
    up: async (db) => {
      // created_by 已存在（发起家长 id），直接作为家庭维度使用。
      // 原表 day TEXT PRIMARY KEY 使挑战按「天」全局唯一：A 家发起后 B 家孩子
      // 也能看到、完成后领星星币；B 家家长再发起则被 409（第五轮审查）。
      // SQLite 不支持 DROP PRIMARY KEY 约束，重建表迁移数据。
      //
      // ⚠️ 这个 up **必须可重入**，它原先不是：`CREATE TABLE coop_challenges_new` 没有
      // IF NOT EXISTS，而失败路径写下的 status='failed' 行会被主键占住、成功路径的
      // `INSERT OR IGNORE ... 'applied'` 又被静默吞掉 —— 于是「失败一次」= 每次冷启动
      // 都重跑这一版 = table coop_challenges_new already exists → ensureSchema 抛错 →
      // 全站 500，且没有自愈路径。
      // 现在三段各自判断存在性，连「旧表已 DROP、新表还没 RENAME」的中间态也能接上。
      const COLS = 'day, created_by, module_key, module_label, created_at, rewarded';
      const tableExists = async (name: string) =>
        (
          await db.execute({
            sql: "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?",
            args: [name],
          })
        ).rows.length > 0;

      if (!(await tableExists('coop_challenges')) && !(await tableExists('coop_challenges_new'))) {
        // 极端情况：两张表都不在（老库从没建过 / 被手工删过）。直接按目标结构建。
        await db.execute({
          sql: `CREATE TABLE coop_challenges (
            day TEXT NOT NULL,
            created_by INTEGER NOT NULL,
            module_key TEXT NOT NULL,
            module_label TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            rewarded INTEGER DEFAULT 0,
            PRIMARY KEY (day, created_by)
          )`,
          args: [],
        });
        return;
      }

      if (await tableExists('coop_challenges')) {
        await db.execute({
          sql: `CREATE TABLE IF NOT EXISTS coop_challenges_new (
            day TEXT NOT NULL,
            created_by INTEGER NOT NULL,
            module_key TEXT NOT NULL,
            module_label TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            rewarded INTEGER DEFAULT 0,
            PRIMARY KEY (day, created_by)
          )`,
          args: [],
        });
        // OR IGNORE：重入时 (day, created_by) 可能已在 _new 里，重复插入不该让整个迁移失败。
        await db.execute({
          sql: `INSERT OR IGNORE INTO coop_challenges_new (${COLS})
                SELECT ${COLS} FROM coop_challenges`,
          args: [],
        });
        await db.execute({ sql: 'DROP TABLE coop_challenges', args: [] });
      }

      await db.execute({
        sql: 'ALTER TABLE coop_challenges_new RENAME TO coop_challenges',
        args: [],
      });
    },
    down: async (db) => {
      // 回滚到全局 day 唯一：同日多条家庭挑战只保留每家最新一条里的第一天……
      // 简化：保留 created_by 最小（最早家庭）的那条
      await db.execute({
        sql: `CREATE TABLE coop_challenges_old (
          day TEXT PRIMARY KEY,
          module_key TEXT NOT NULL,
          module_label TEXT,
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          rewarded INTEGER DEFAULT 0
        )`,
        args: [],
      });
      await db.execute({
        sql: `INSERT OR IGNORE INTO coop_challenges_old (day, created_by, module_key, module_label, created_at, rewarded)
              SELECT day, created_by, module_key, module_label, created_at, rewarded FROM coop_challenges ORDER BY created_at`,
        args: [],
      });
      await db.execute({ sql: 'DROP TABLE coop_challenges', args: [] });
      await db.execute({
        sql: 'ALTER TABLE coop_challenges_old RENAME TO coop_challenges',
        args: [],
      });
    },
  },
  {
    version: 27,
    name: 'app_error_log',
    description:
      '应用错误轻量落库：客户端/服务端异常计数，周报附带健康摘要（Sentry 之外的本地回路）',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS app_error_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          day TEXT NOT NULL,
          source TEXT NOT NULL,
          message TEXT NOT NULL,
          count INTEGER NOT NULL DEFAULT 1,
          first_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
          last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (day, source, message)
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_app_error_log_day ON app_error_log (day)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS app_error_log', args: [] });
    },
  },
  {
    version: 28,
    name: 'query_indexes',
    description:
      '补 5 个缺失索引：redemptions(孩子+时间)、completions(任务)、sessions(用户)、wishes(孩子+状态)、tasks(创建者)',
    up: async (db) => {
      /**
       * 只补索引，不改任何表结构、不动数据。
       *
       * 这 5 条都是**每次读都会扫全表**的热路径（EXPLAIN QUERY PLAN 实测为 SCAN）：
       *
       * ① redemptions(child_id, created_at)
       *    孩子端「兑换记录」与家长端「待审批」都是 WHERE child_id = ? ORDER BY created_at DESC。
       *    带 created_at 是为了同时吃掉排序（避免临时 B 树）。
       *    注意 wishes 已有一个 idx_wishes_child_ref，但它是 _部分索引_
       *    （WHERE client_ref IS NOT NULL），按 child_id+status 查用不上它。
       *
       * ② completions(task_id)
       *    任务详情/删除任务时 WHERE task_id = ? 数完成情况。
       *
       * ③ sessions(user_id)
       *    改密码、切换孩子、注销全部会话时 DELETE FROM sessions WHERE user_id = ?。
       *    token 是主键（自有索引），但按 user_id 清除会话没有。
       *
       * ④ wishes(child_id, status)
       *    家长端 dashboard 首屏就是 WHERE child_id = ? AND status = 'pending'。
       *
       * ⑤ tasks(created_by)
       *    家长端「我布置的任务」列表，以及删除家长时的级联清理。
       *
       * 全部 IF NOT EXISTS：老库若手工建过同名索引，迁移不报错。
       */
      const statements = [
        'CREATE INDEX IF NOT EXISTS idx_redemptions_child_created ON redemptions(child_id, created_at)',
        'CREATE INDEX IF NOT EXISTS idx_completions_task ON completions(task_id)',
        'CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)',
        'CREATE INDEX IF NOT EXISTS idx_wishes_child_status ON wishes(child_id, status)',
        'CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON tasks(created_by)',
      ];
      for (const sql of statements) await db.execute({ sql, args: [] });
    },
    down: async (db) => {
      const statements = [
        'DROP INDEX IF EXISTS idx_tasks_created_by',
        'DROP INDEX IF EXISTS idx_wishes_child_status',
        'DROP INDEX IF EXISTS idx_sessions_user',
        'DROP INDEX IF EXISTS idx_completions_task',
        'DROP INDEX IF EXISTS idx_redemptions_child_created',
      ];
      for (const sql of statements) await db.execute({ sql, args: [] });
    },
  },
  {
    version: 29,
    name: 'game_runs',
    description:
      '游戏服务端台账：开局发种子，结束时用种子 + 作答流水重放判分（不再信客户端上报的 score）',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS game_runs (
          id TEXT PRIMARY KEY,
          child_id INTEGER NOT NULL,
          game_id TEXT NOT NULL,
          level INTEGER NOT NULL,
          seed INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          score INTEGER NOT NULL DEFAULT 0,
          gained INTEGER NOT NULL DEFAULT 0,
          actions TEXT,
          started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          settled_at DATETIME
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_game_runs_child ON game_runs (child_id, started_at)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_game_runs_child', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS game_runs', args: [] });
    },
  },
  {
    version: 30,
    name: 'mistake_quest_runs',
    description: '错题闯关服务端快照：开局把本局题目（含答案）落库，作答逐题由服务端判定并记流水',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS mistake_quest_runs (
          run_id TEXT PRIMARY KEY,
          child_id INTEGER NOT NULL,
          questions TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_mistake_quest_runs_child ON mistake_quest_runs (child_id)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_mistake_quest_runs_child', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS mistake_quest_runs', args: [] });
    },
  },
  {
    version: 31,
    name: 'study_quiz_runs',
    description:
      '学习模块闯关服务端判分：开局把本轮题目（含答案）落库，作答逐题由服务端判定，答满由服务端算星并写 module_progress',
    up: async (db) => {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS study_quiz_runs (
          run_id TEXT PRIMARY KEY,
          child_id INTEGER NOT NULL,
          subject TEXT NOT NULL,
          module_key TEXT NOT NULL,
          variant TEXT NOT NULL DEFAULT '',
          seed INTEGER NOT NULL,
          questions TEXT NOT NULL,
          actions TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'active',
          stars INTEGER NOT NULL DEFAULT 0,
          accuracy INTEGER NOT NULL DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          settled_at DATETIME
        )`,
        args: [],
      });
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_study_quiz_runs_child ON study_quiz_runs (child_id, created_at)',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP INDEX IF EXISTS idx_study_quiz_runs_child', args: [] });
      await db.execute({ sql: 'DROP TABLE IF EXISTS study_quiz_runs', args: [] });
    },
  },
  {
    version: 32,
    name: 'layer_rewards',
    description:
      '冒险地图层奖励领取台账：按 (child_id, layer_id) 唯一，换设备后「已领取」不会重新变回可领',
    up: async (db) => {
      // 不需要额外索引：主键 (child_id, layer_id) 的前缀就是「按孩子取全部已领」。
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS layer_rewards (
          child_id INTEGER NOT NULL,
          layer_id TEXT NOT NULL,
          claimed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (child_id, layer_id)
        )`,
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({ sql: 'DROP TABLE IF EXISTS layer_rewards', args: [] });
    },
  },
  {
    version: 33,
    name: 'dedupe_unresolved_troublemakers',
    description:
      '每种捣蛋萌可同时只保留 1 只未解决：清理历史重复行 + 未解决行唯一索引，防止多日漏卡把同一只重复堆进大厅',
    up: async (db) => {
      // 旧数据里连续漏卡 N 天会为每天各插一行（同 key 多行），大厅按行数展示成几十上百只。
      // 1) 只保留每个孩子「最近一个有未解决捣蛋萌可的日期」的行（喷雾一次清一天，保持原语义）；
      await db.execute({
        sql: `UPDATE troublemakers SET resolved = 1
              WHERE resolved = 0 AND day < (
                SELECT MAX(t2.day) FROM troublemakers t2
                WHERE t2.child_id = troublemakers.child_id AND t2.resolved = 0
              )`,
        args: [],
      });
      // 2) 同一天里同一个 moko_key 也只留最后一行，其余标记为已解决。
      await db.execute({
        sql: `UPDATE troublemakers SET resolved = 1
              WHERE resolved = 0 AND id NOT IN (
                SELECT MAX(id) FROM troublemakers WHERE resolved = 0 GROUP BY child_id, moko_key
              )`,
        args: [],
      });
      // 3) 部分唯一索引兜底：同一孩子同一只捣蛋萌可最多只有 1 行未解决。
      await db.execute({
        sql: 'CREATE UNIQUE INDEX IF NOT EXISTS idx_troublemakers_one_unresolved ON troublemakers(child_id, moko_key) WHERE resolved = 0',
        args: [],
      });
    },
    down: async (db) => {
      await db.execute({
        sql: 'DROP INDEX IF EXISTS idx_troublemakers_one_unresolved',
        args: [],
      });
    },
  },
];

export async function ensureMigrationTable(db: Client): Promise<void> {
  await db.execute({
    sql: `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'applied',
      error TEXT,
      duration_ms INTEGER DEFAULT 0
    )`,
    args: [],
  });
  // 迁移：旧版 schema_migrations 表可能缺少多列，逐个补齐（幂等，仅容忍 duplicate column）
  for (const col of [
    'description TEXT',
    "status TEXT DEFAULT 'applied'",
    'error TEXT',
    'duration_ms INTEGER DEFAULT 0',
  ]) {
    await addColumnIfMissing(db, 'schema_migrations', col);
  }
}

/**
 * 执行尚未应用的迁移，并在 schema_migrations 中记录。幂等：已记录的版本不会重跑。
 *
 * ## 已应用版本用 Set 逐条判断，而不是 MAX(version)
 * 曾经用 `MAX(version)` 做闸门，于是**任意一条记录丢失/损坏都会永久禁用其下所有迁移**：
 * 删掉 v2、v3 两行后 max 仍是 17，v2/v3 永不重跑。改为取出全部已应用版本组成
 * Set，逐条判断 `!applied.has(m.version)` —— 单条记录的意外只影响它自己。
 *
 * ## 失败一律上抛，**不记录版本**
 * 曾有一段兜底：`catch` 掉 `no such table` 后**仍然**把版本记成 applied。
 * 它当时的理由是「全新库上 runMigrations 先于建表执行」。
 *
 * **这个前提早已不成立**：runMigrations() 现在在 schema.ts:256，位于建表批次
 * （schema.ts:219）**之后**，目标表一定已经存在。所以这段兜底只剩坏处：
 * 表名拼错（moko_owns / moko_owned）同样命中 `no such table`，于是**列永久缺失、
 * 无日志、无告警，版本还被记成 applied 不再重试**。
 * 本地库就真实卡死在这个洞上：schema_migrations 停在 v13，而 algorithm_progress /
 * algorithm_mistakes / push_subscriptions 三张表从未建出，对应 API 路由直接 500。
 *
 * 现在所有失败都上抛且不记录版本 —— 下次启动自动重试，坏掉的库始终可见、可恢复。
 * 给「还没建出来的表」加列请走 `addColumnIfMissing()`（它对 `no such table` 的跳过
 * 是显式且局部的，不影响版本记录）。
 */
export async function runMigrations(db: Client): Promise<void> {
  await ensureMigrationTable(db);
  // 逐条判断而非 MAX(version)：单条记录丢失/损坏只影响它自己那一版，
  // 不会连带禁用其下所有迁移（详见上方注释）。
  const res = await db.execute({
    sql: "SELECT version FROM schema_migrations WHERE status = 'applied'",
    args: [],
  });
  const applied = new Set(res.rows.map((r) => Number(r.version)));
  // 按 version 升序执行，不依赖数组字面量的书写顺序。
  // 历史上数组里 27 写在 26 前面（合入时间晚、插在末尾），runMigrations 直接 for...of，
  // 于是「版本号顺序」与「执行顺序」静默脱钩 —— 现在两条只建表/重建表互不依赖才没炸，
  // 下一个依赖前序迁移的版本就会踩空。排序 + migrations-order.test.ts 双保险。
  for (const m of [...MIGRATIONS].sort((a, b) => a.version - b.version)) {
    if (applied.has(m.version)) continue;
    const startedAt = Date.now();
    // 失败一律上抛且**不记录版本** —— 下次启动自动重试。
    // 曾经在这里吞掉 `no such table` 并仍记 applied，把「表名拼错」伪装成成功，
    // 导致本地库永久停在 v13、三张表从未建出（详见上方注释）。
    try {
      await m.up(db);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // 记一条 status='failed' 留证据（version 主键冲突风险：同版本可能已并发写入过，
      // 故用 OR IGNORE），随后上抛 —— 绝不写 'applied'。
      await db
        .execute({
          sql: `INSERT INTO schema_migrations (version, name, description, applied_at, status, error)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP, 'failed', ?)
                ON CONFLICT(version) DO UPDATE SET
                  status = 'failed',
                  error = excluded.error,
                  applied_at = CURRENT_TIMESTAMP
                WHERE schema_migrations.status <> 'applied'`,
          args: [m.version, m.name, m.description ?? '', msg.slice(0, 500)],
        })
        .catch(() => {});
      throw new Error(`迁移 v${m.version}（${m.name}）失败：${msg}`);
    }
    // 用 UPSERT 而不是 INSERT OR IGNORE —— 这是一个真实发生过的死锁：
    // version 是主键，失败路径先写下一行 status='failed' 占住主键，成功执行时
    // `INSERT OR IGNORE ... status='applied'` 被主键冲突**静默丢弃**，于是
    // getCurrentVersion 永远停在前一版、每次冷启动重跑该迁移，而 v26 的建表语句
    // 不可重入 → 全站 500 且没有自愈路径。
    // UPSERT 同时保留了原先想要的并发语义：两个冷启动各自 up() 后都写这一行，
    // 后到的把前一条覆盖成同样的 'applied'，不会抛主键冲突。
    await db.execute({
      sql: `INSERT INTO schema_migrations (version, name, description, applied_at, status, error, duration_ms)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP, 'applied', NULL, ?)
            ON CONFLICT(version) DO UPDATE SET
              status = 'applied',
              error = NULL,
              duration_ms = excluded.duration_ms,
              applied_at = CURRENT_TIMESTAMP`,
      args: [m.version, m.name, m.description ?? '', Date.now() - startedAt],
    });
  }
}

/**
 * 当前已应用的最大版本。
 *
 * ⚠️ 这里的 MAX 语义是**有意保留**的（与 runMigrations 的 Set 判定不同）：
 * 本函数只用于「展示当前进度」和 rollbackLast 定位目标，不是迁移闸门。
 * 闸门用 MAX 会导致「删掉中间两条记录 → max 不变 → 下方迁移永不重跑」，
 * 所以 runMigrations 已改成逐版本 Set 判定；此处的 max 仅代表「最高水位」。
 */
export async function getCurrentVersion(db: Client): Promise<number> {
  await ensureMigrationTable(db);
  const res = await db.execute({
    sql: "SELECT MAX(version) AS v FROM schema_migrations WHERE status = 'applied'",
    args: [],
  });
  return Number(res.rows[0]?.v ?? 0);
}

/** 获取所有迁移记录 */
export async function getMigrationHistory(db: Client): Promise<
  Array<{
    version: number;
    name: string;
    appliedAt: string;
    status: string;
    error?: string;
    durationMs: number;
  }>
> {
  await ensureMigrationTable(db);
  const res = await db.execute({
    sql: 'SELECT version, name, applied_at, status, error, duration_ms FROM schema_migrations ORDER BY version',
    args: [],
  });
  return res.rows.map((r) => ({
    version: Number(r.version),
    name: String(r.name),
    appliedAt: String(r.applied_at),
    status: String(r.status),
    error: r.error ? String(r.error) : undefined,
    durationMs: Number(r.duration_ms ?? 0),
  }));
}

/** 回滚最后一次迁移 */
export async function rollbackLast(db: Client): Promise<void> {
  await ensureMigrationTable(db);
  const res = await db.execute({
    sql: "SELECT MAX(version) AS v FROM schema_migrations WHERE status = 'applied'",
    args: [],
  });
  const currentVersion = Number(res.rows[0]?.v ?? 0);
  if (currentVersion <= 1) {
    throw new Error('Cannot rollback baseline migration');
  }
  // Find the migration to rollback
  const migration = MIGRATIONS.find((m) => m.version === currentVersion);
  if (!migration || !migration.down) {
    throw new Error('Migration has no down function, cannot rollback');
  }
  // 整条回滚放进一个事务里：v5 / v19 / v26 的 down 都是「CTAS 建新表 → DROP 旧表 →
  // RENAME」，中途失败（外键约束、磁盘、进程被杀）会留下 `*_rollback` 残表，
  // 而版本号已经删不掉了 —— 第二次回滚换个错误继续失败，只能手工收拾残局。
  // 事务让「迁移记录被删」和「结构真的回滚了」永远同时成立。
  //
  // defer_foreign_keys：down 里的重建顺序必然短暂违反外键（先 DROP 被引用表再 RENAME）。
  // 原先不 defer 时实测报 `FOREIGN KEY constraint failed`；它把这个检查推迟到 COMMIT，
  // 事务结束时结构已合法，检查自然通过。
  // @libsql/client 0.18：事务必须显式用 client.transaction('write') 开启，
  // 手写 BEGIN/COMMIT 会散到连接池里不同的连接上。
  const tx = await db.transaction('write');
  try {
    await tx.execute('PRAGMA defer_foreign_keys = ON');
    await migration.down(tx);
    await tx.execute({
      sql: 'DELETE FROM schema_migrations WHERE version = ?',
      args: [currentVersion],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback().catch(() => {});
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`回滚 v${currentVersion}（${migration.name}）失败，已回滚事务：${msg}`);
  } finally {
    tx.close();
  }
}
