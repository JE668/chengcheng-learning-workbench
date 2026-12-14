/**
 * 基础设施层 SQL 收敛：登录 / 客户端错误上报 / Web Push 订阅 / 定时任务 / 备份恢复。
 *
 * 原先这些语句散在 9 个路由文件里（auth/login、client-error、push/*、cron/*、backup）。
 * 同一张表的口径（列名、ON CONFLICT 目标、事务边界）由各路由各写一遍，没有任何地方
 * 保证一致 —— push_subscriptions 的 `ON CONFLICT(endpoint)` 事故就是代价：SQL 与表上
 * 真实唯一约束不匹配，路由每次都 500，而只有打真实库的测试才发现得了。
 * 现在按表收敛到本模块：路由只保留身份校验、参数解析与校验、错误码/中文文案、
 * 响应体整形；语句逐字搬运，参数顺序与个数与搬运前完全一致。
 *
 * 事务原语（BEGIN IMMEDIATE / COMMIT / ROLLBACK / defer_foreign_keys）也放在这里，
 * 但调用方仍须把整段流程包在**同一个** withWriteLock 事务边界内。
 */
import { getDb } from '@/lib/db';

/** 表名来自调用方白名单（EXPORT_TABLES / IMPORT_TABLES），这里再兜一层标识符校验，
 *  杜绝把外部输入拼进 SQL 标识符位置。 */
function assertTableName(table: string): void {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) {
    throw new Error('invalid table name: ' + table);
  }
}

/* ── 登录 ─────────────────────────────────────────────────────────── */

/** 按用户名取整行（登录校验用；不存在时 rows 为空，由路由跑假哈希防枚举）。 */
export async function getUserByUsername(username: string) {
  const res = await getDb().execute({
    sql: 'SELECT * FROM users WHERE username = ?',
    args: [username],
  });
  return res.rows;
}

/* ── 客户端错误聚合 ───────────────────────────────────────────────── */

/** 按 (day, source, message) 聚合 UPSERT 计数：同一错误反复发生只 +1，不膨胀表。 */
export async function createOrIncrementAppError(day: string, source: string, message: string) {
  return getDb().execute({
    sql: `INSERT INTO app_error_log (day, source, message, count)
          VALUES (?, ?, ?, 1)
          ON CONFLICT (day, source, message)
          DO UPDATE SET count = count + 1, last_seen = CURRENT_TIMESTAMP`,
    args: [day, source, message],
  });
}

/* ── Web Push 订阅 ────────────────────────────────────────────────── */

/**
 * 订阅写入（同一孩子 + 同一 endpoint 复订阅则更新密钥）。
 *
 * ⚠️ conflict target 必须与表上真实存在的唯一约束一致。
 * 表定义是 UNIQUE(child_id, endpoint)（migrations 的 create_push_subscriptions_table），
 * 而这里原先写的是 ON CONFLICT(endpoint) —— SQLite 在**准备语句时**就会拒绝：
 *   SQLITE_ERROR: ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint
 * 于是 POST /api/push/subscribe **每次调用都 500**，Web Push 订阅从未成功过。
 * 另外原 SQL 还写了 updated_at = CURRENT_TIMESTAMP，但该表**没有 updated_at 列**
 * （只有 created_at），即便 conflict target 对了也会报 no such column。
 * 现已换成与 UNIQUE(child_id, endpoint) 匹配、且只写存在列的版本。
 */
export async function createOrUpdatePushSubscription(
  childId: number,
  endpoint: string,
  p256dh: string,
  auth: string
) {
  return getDb().execute({
    sql: `INSERT INTO push_subscriptions (child_id, endpoint, p256dh, auth, created_at)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(child_id, endpoint) DO UPDATE SET
            p256dh = excluded.p256dh,
            auth = excluded.auth`,
    args: [childId, endpoint, p256dh, auth],
  });
}

/** 某个孩子名下的全部推送订阅（欢迎通知 / 测试推送共用）。 */
export async function getPushSubscriptionsForChild(childId: number) {
  const res = await getDb().execute({
    sql: 'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE child_id = ?',
    args: [childId],
  });
  return res.rows;
}

/** 取消订阅：作用域按 child_id，删不到别人的订阅。 */
export async function deletePushSubscription(childId: number, endpoint: string) {
  return getDb().execute({
    sql: 'DELETE FROM push_subscriptions WHERE child_id = ? AND endpoint = ?',
    args: [childId, endpoint],
  });
}

/* ── 定时任务 ─────────────────────────────────────────────────────── */

/** 全部孩子账号（id + 展示名），remind / weekly-report 共用的遍历口径。 */
export async function getChildAccounts() {
  const res = await getDb().execute({
    sql: "SELECT id, display_name FROM users WHERE role = 'child'",
    args: [],
  });
  return res.rows;
}

/** 某孩子某天「已确认」的打卡科目数（>=3 视为三科全勤）。 */
export async function countConfirmedCheckins(childId: number, day: string) {
  const res = await getDb().execute({
    sql: "SELECT COUNT(*) AS n FROM daily_checkins WHERE child_id = ? AND day = ? AND status = 'confirmed'",
    args: [childId, day],
  });
  return res.rows;
}

/** 按角色取用户 id 列表（每日结算遍历孩子用）。 */
export async function getUserIdsByRole(role: string) {
  const res = await getDb().execute({
    sql: 'SELECT id FROM users WHERE role = ?',
    args: [role],
  });
  return res.rows;
}

/** 批量读回城堡状态（结算后一次性读，避免每娃再单独 SELECT）。 */
export async function getCastleStatesByIds(ids: number[]) {
  const placeholders = ids.map(() => '?').join(',');
  const res = await getDb().execute({
    sql:
      'SELECT child_id, prosperity, star_coins FROM castle_state WHERE child_id IN (' +
      placeholders +
      ')',
    args: ids,
  });
  return res.rows;
}

/** 今天是否已经发过周报（幂等闸）。 */
export async function countWeeklyReportSent(day: string) {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) AS n FROM weekly_report_sent WHERE day = ?',
    args: [day],
  });
  return res.rows;
}

/** 旧库未迁移时补建幂等表（首次周报仍会正常推送）。 */
export async function createWeeklyReportSentTable() {
  return getDb().execute({
    sql: `CREATE TABLE IF NOT EXISTS weekly_report_sent (
        day TEXT PRIMARY KEY,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
    args: [],
  });
}

/** 本周应用异常聚合（种类数 + 总次数），Sentry 之外的家长可见回路。 */
export async function getAppErrorStats(fromDay: string, toDay: string) {
  const res = await getDb().execute({
    sql: `SELECT COUNT(*) AS n, COALESCE(SUM(count), 0) AS total
            FROM app_error_log WHERE day BETWEEN ? AND ?`,
    args: [fromDay, toDay],
  });
  return res.rows;
}

/** 三科全勤天数：每天 3 科都 confirmed 才算一天全勤。 */
export async function countPerfectCheckinDays(childId: number, fromDay: string, toDay: string) {
  const res = await getDb().execute({
    sql: `SELECT COUNT(*) AS n FROM (
              SELECT day FROM daily_checkins
              WHERE child_id = ? AND day BETWEEN ? AND ? AND status = 'confirmed'
              GROUP BY day HAVING COUNT(*) >= 3
            )`,
    args: [childId, fromDay, toDay],
  });
  return res.rows;
}

/** 学习分钟数（study_sessions 心跳分钟合计）。 */
export async function getStudyMinutesSum(childId: number, fromDay: string, toDay: string) {
  const res = await getDb().execute({
    sql: 'SELECT COALESCE(SUM(minutes), 0) AS m FROM study_sessions WHERE child_id = ? AND day BETWEEN ? AND ?',
    args: [childId, fromDay, toDay],
  });
  return res.rows;
}

/** 本周新解锁萌可数（moko_owned 最近 7 天）。 */
export async function countNewMokos(childId: number) {
  const res = await getDb().execute({
    sql: "SELECT COUNT(*) AS n FROM moko_owned WHERE child_id = ? AND created_at >= date('now', '-7 days')",
    args: [childId],
  });
  return res.rows;
}

/** 本周清零错题数。 */
export async function countResolvedMistakesSince(childId: number, fromDay: string) {
  const res = await getDb().execute({
    // mistakes 表无 updated_at：resolved=1 后 next_review 停在最后复习日，
    // 用它近似「本周清掉的错题」（freshness 足够周报粒度）
    sql: 'SELECT COUNT(*) AS n FROM mistakes WHERE child_id = ? AND resolved = 1 AND next_review >= ?',
    args: [childId, fromDay],
  });
  return res.rows;
}

/** 幂等标记：同一自然日重复调用只推一次。 */
export async function createWeeklyReportSent(day: string) {
  return getDb().execute({
    sql: 'INSERT OR IGNORE INTO weekly_report_sent (day) VALUES (?)',
    args: [day],
  });
}

/* ── 备份 / 恢复 ──────────────────────────────────────────────────── */

/** 家长的密码哈希（导出/导入前的密码闸校验用）。 */
export async function getPasswordHashById(userId: number) {
  const res = await getDb().execute({
    sql: 'SELECT password_hash FROM users WHERE id = ?',
    args: [userId],
  });
  return res.rows;
}

/**
 * users 表导出列白名单：**不含 password_hash**。
 * 新增列时需同步这里，否则新列不会进入备份（宁可漏列，也不要把凭据带出去）。
 */
const USER_EXPORT_COLUMNS = [
  'id',
  'username',
  'role',
  'display_name',
  'parent_id',
  'selected_child_id',
  'cert_pref',
  'created_at',
];

/** 导出 users（列白名单，杜绝 SELECT * 把 password_hash 带出去）。 */
export async function getUsersForBackup() {
  const cols = USER_EXPORT_COLUMNS.join(', ');
  const res = await getDb().execute({ sql: `SELECT ${cols} FROM users`, args: [] });
  return res.rows;
}

/** 导出任意白名单表的全量行（表名由调用方的 EXPORT_TABLES 决定）。 */
export async function getAllRowsFromTable(table: string) {
  assertTableName(table);
  const res = await getDb().execute({ sql: 'SELECT * FROM ' + table, args: [] });
  return res.rows;
}

/** 清表前的全量密码哈希快照（备份文件不含该列，恢复时按 id 回填）。 */
export async function getAllPasswordHashes() {
  const res = await getDb().execute({ sql: 'SELECT id, password_hash FROM users', args: [] });
  return res.rows;
}

/** 开启写事务（libSQL 单连接，须与 withWriteLock 同一临界区）。 */
export async function beginWriteTransaction() {
  return getDb().execute('BEGIN IMMEDIATE');
}

/** 事务内推迟外键检查：只到 COMMIT 才校验，事务外 foreign_keys 始终保持 1。 */
export async function deferForeignKeyChecks() {
  return getDb().execute('PRAGMA defer_foreign_keys = ON');
}

export async function commitWriteTransaction() {
  return getDb().execute('COMMIT');
}

export async function rollbackWriteTransaction() {
  return getDb().execute('ROLLBACK');
}

/** 清空单表（恢复前按外键依赖顺序逐表清空）。 */
export async function deleteAllFromTable(table: string) {
  assertTableName(table);
  return getDb().execute({ sql: 'DELETE FROM ' + table, args: [] });
}

/** 目标表真实存在的列（恢复时过滤备份 JSON 的列名，杜绝列名注入）。 */
export async function getTableColumns(table: string) {
  assertTableName(table);
  const res = await getDb().execute({ sql: 'PRAGMA table_info(' + table + ')', args: [] });
  return res.rows;
}

/** 按列白名单插入一行（恢复时逐条写，保证都落在同一事务里）。 */
export async function createRowInTable(
  table: string,
  cols: string[],
  values: (string | number | boolean | null)[]
) {
  assertTableName(table);
  const placeholders = cols.map(() => '?').join(', ');
  return getDb().execute({
    sql: 'INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + placeholders + ')',
    args: values,
  });
}
