/**
 * 任务读写（RSC 页面 + API 路由共用）。
 *
 * 原先这些 SQL 散在两处：
 *   - RSC 页面：首页与「我的任务」页各自把查询写在 page.tsx 里；
 *   - API 路由：api/tasks（列表/新建）、api/tasks/[id]（改/删）、
 *     api/tasks/[id]/complete（领分）、api/tasks/game-complete（游戏积分）。
 * 两处口径必须一致却没地方保证：孩子能看到哪些任务 = 本家庭任务
 * （assigned_to IS NULL）+ 指派给自己的；ownership / 防重放 / 每日一次
 * 这些写入口径也只写在路由里。现在统一收敛到这一层，路由只保留鉴权、
 * 入参校验与响应整形。
 *
 * ⚠️ 必须走 barrel '@/lib/db'：测试用 vi.mock('@/lib/db') 注入假 db，
 * 直接 import db-core 会让 mock 失效、测试连真实数据库。
 */
import { getDb, withWriteLock } from '@/lib/db';
import { LOCAL_DAY_COL } from '@/lib/date';

/** 任务列表列（家长/孩子两个 GET 共用一份，避免列口径分叉）。 */
const TASK_COLS = 'id, title, subject, description, points, created_by, assigned_to, created_at';

/* ------------------------------ 页面读接口 ------------------------------ */

/** 孩子还没完成的任务（首页用，取最近创建的 limit 条）。 */
export async function getOpenTasksForChild(childId: number, limit = 5) {
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT t.id, t.title, t.subject, t.points
          FROM tasks t
          LEFT JOIN completions c ON c.task_id = t.id AND c.child_id = ?
          WHERE c.task_id IS NULL
            AND (t.assigned_to IS NULL OR t.assigned_to = ?)
          ORDER BY t.created_at DESC LIMIT ?`,
    args: [childId, childId, limit],
  });
  return res.rows;
}

/** 孩子可见的全部任务（新→旧），含已完成的（完成态由 getCompletedTaskIds 标注）。 */
export async function getTasksForChild(childId: number) {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT * FROM tasks WHERE assigned_to IS NULL OR assigned_to = ? ORDER BY created_at DESC',
    args: [childId],
  });
  return res.rows;
}

/** 孩子已完成的任务 id 集合（Set，便于 O(1) 判断）。 */
export async function getCompletedTaskIds(childId: number): Promise<Set<number>> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT task_id FROM completions WHERE child_id = ?',
    args: [childId],
  });
  return new Set(res.rows.map((r) => Number(r.task_id)));
}

/* ------------------------------ 游戏凭证 ------------------------------ */

/**
 * 这个孩子玩过哪些游戏（completions.source 落在 gameIds 里的去重集合）。
 * 萌可小任务的「游戏类凭证」用它判断解锁（口径见 api/child-tasks.computeUnlocked）。
 */
export async function getPlayedGameSources(
  childId: number,
  gameIds: string[]
): Promise<Set<string>> {
  if (!gameIds.length) return new Set();
  const placeholders = gameIds.map(() => '?').join(',');
  const res = await getDb().execute({
    sql: `SELECT DISTINCT source FROM completions WHERE child_id = ? AND source IN (${placeholders})`,
    args: [childId, ...gameIds],
  });
  return new Set(res.rows.map((r) => String(r.source)));
}

/* ------------------------------ 路由读接口 ------------------------------ */

/**
 * 孩子可见的任务（api/tasks GET，带完成态）。
 *
 * 归属过滤：**本家庭**的全家任务（assigned_to IS NULL）+ 指派给自己的。
 * 家庭维度 = created_by（任务一律由家长创建，created_by 即家长 id）；
 * 原实现缺这一层时，assigned_to IS NULL 的任务对所有家庭的孩子可见、
 * 可完成、可领分（第五轮审查 2026-11-12 记录在案，本轮补上）。
 */
export async function getVisibleTasksForChild(
  childId: number,
  familyRootId: number,
  subject?: string | null
) {
  const db = getDb();
  let sql = `SELECT ${TASK_COLS} FROM tasks WHERE (assigned_to IS NULL OR assigned_to = ?) AND created_by = ?`;
  const args: (string | number)[] = [childId, familyRootId];
  if (subject) {
    sql += ' AND subject = ?';
    args.push(subject);
  }
  sql += ' ORDER BY created_at DESC';
  const res = await db.execute({ sql, args });
  return res.rows;
}

/** 家长名下的全部任务（api/tasks GET，同家庭收敛口径）。 */
export async function getTasksForParent(parentId: number) {
  const res = await getDb().execute({
    sql: `SELECT ${TASK_COLS} FROM tasks WHERE created_by = ? ORDER BY created_at DESC`,
    args: [parentId],
  });
  return res.rows;
}

/** 某个 id 是否**自己名下**的孩子（指派校验用，防越权指派/IDOR）。 */
export async function isOwnChild(parentId: number, childId: number): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM users WHERE id = ? AND parent_id = ? AND role = ?',
    args: [childId, parentId, 'child'],
  });
  return res.rows.length > 0;
}

/** 任务是否由该家长创建（改/删的越权闸）。 */
export async function isTaskOwnedByParent(taskId: number, parentId: number): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM tasks WHERE id = ? AND created_by = ?',
    args: [taskId, parentId],
  });
  return res.rows.length > 0;
}

/** 单个任务整行（完成接口要读 points / assigned_to / created_by / title）。 */
export async function getTaskById(taskId: number) {
  const res = await getDb().execute({ sql: 'SELECT * FROM tasks WHERE id = ?', args: [taskId] });
  return res.rows;
}

/* --------------------------------- 写 --------------------------------- */

export interface CreateTaskInput {
  title: string;
  subject: string;
  description: string;
  points: number;
  createdBy: number;
  assignedTo: number | null;
}

export async function createTask(input: CreateTaskInput): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO tasks (title, subject, description, points, created_by, assigned_to) VALUES (?, ?, ?, ?, ?, ?)',
    args: [
      input.title,
      input.subject,
      input.description,
      input.points,
      input.createdBy,
      input.assignedTo,
    ],
  });
}

export interface UpdateTaskInput {
  taskId: number;
  title: string;
  subject: string;
  description: string;
  points: number;
  assignedTo: number | null;
}

export async function updateTask(input: UpdateTaskInput): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE tasks SET title = ?, subject = ?, description = ?, points = ?, assigned_to = ? WHERE id = ?',
    args: [
      input.title,
      input.subject,
      input.description,
      input.points,
      input.assignedTo,
      input.taskId,
    ],
  });
}

/**
 * 删除任务：先清该任务的完成记录（外键无级联），再删任务本身。
 * 两条写收进一个事务：中途崩溃不至于「积分记录没了任务还在」。
 */
export async function deleteTaskCascade(taskId: number): Promise<void> {
  const db = getDb();
  await withWriteLock(async () => {
    await db.execute('BEGIN IMMEDIATE');
    try {
      await db.execute({ sql: 'DELETE FROM completions WHERE task_id = ?', args: [taskId] });
      await db.execute({ sql: 'DELETE FROM tasks WHERE id = ?', args: [taskId] });
      await db.execute('COMMIT');
    } catch (e) {
      await db.execute('ROLLBACK');
      throw e;
    }
  });
}

/* ------------------------------- 积分入账 ------------------------------- */

/**
 * 领任务积分，返回受影响行数：0 = 该孩子已领过（防重放刷分）。
 * 原子 INSERT ... WHERE NOT EXISTS，并发重复提交也只会有一条成功。
 */
export async function claimTaskCompletion(
  taskId: number,
  childId: number,
  points: number
): Promise<number> {
  const res = await getDb().execute({
    sql: `INSERT INTO completions (task_id, child_id, points)
          SELECT ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM completions WHERE task_id = ? AND child_id = ?)`,
    args: [taskId, childId, points, taskId, childId],
  });
  return Number(res.rowsAffected ?? 0);
}

/**
 * 游戏积分入账，返回受影响行数：0 = 这个孩子今天已经玩过这个游戏。
 * created_at 是 UTC 的 CURRENT_TIMESTAMP，用 LOCAL_DAY_COL（'localtime'）折算到
 * 服务器本地日期，与 today（本地日期）对齐，避免部署在 UTC 服务器时跨时区错位。
 */
export async function claimDailyGameCompletion(
  childId: number,
  points: number,
  gameId: string,
  today: string
): Promise<number> {
  const res = await getDb().execute({
    sql: `INSERT INTO completions (child_id, points, source)
          SELECT ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM completions WHERE child_id = ? AND source = ? AND ${LOCAL_DAY_COL} = ?)`,
    args: [childId, points, gameId, childId, gameId, today],
  });
  return Number(res.rowsAffected ?? 0);
}
