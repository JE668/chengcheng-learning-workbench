/**
 * 剧情（story）读故事 / 答题 / 捕捉萌可的 SQL 收敛层。
 *
 * 原先这些语句散在四个路由里：
 *   - app/api/story/read     标记「这一集已读完」
 *   - app/api/story/progress 汇总「已捕捉 / 已读 / 已答对 / 捕捉券余额」
 *   - app/api/story/quiz     答题前校验「必须先读完」+ 记录「已答对」
 *   - app/api/story/capture  捕捉准入校验 + 事务内的一组写盘
 * 「读完 → 答对 → 捕捉」本是同一个完整性契约，四处各写一份 SQL 时口径容易漂移
 * （漏一个 child_id 条件就会串娃，漏一次 INSERT OR IGNORE 就会重复发积分）。
 * 收敛到这里后口径只写一次，路由只保留身份校验、参数校验、错误码与返回值整形。
 *
 * 事务：捕捉一次要写 story_progress / capture_tickets / moko_owned / completions
 * 四张表，必须原子。本地单连接同步驱动下用手写 BEGIN IMMEDIATE + 进程内互斥锁
 * 串行化（为什么不用 transaction()：它会新开连接，见 db-core 的 withWriteLock 说明）。
 * 事务边界由 runStoryCaptureTransaction 统一持有，路由只声明「这一段要不要提交」。
 */
import { getDb, withWriteLock } from '@/lib/db';

/* ----------------------------- 已读 / 已答对 ----------------------------- */

/** 标记某一集已读完；重复调用靠 (child_id, chapter_id) 唯一约束保持幂等。 */
export async function createStoryRead(childId: number, chapterId: string): Promise<void> {
  await getDb().execute({
    sql: `INSERT OR IGNORE INTO story_read (child_id, chapter_id) VALUES (?, ?)`,
    args: [childId, chapterId],
  });
}

/** 这个孩子是否已读完这一集（答题与捕捉的前置条件）。 */
export async function hasReadStory(childId: number, chapterId: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM story_read WHERE child_id = ? AND chapter_id = ?',
    args: [childId, chapterId],
  });
  return res.rows.length > 0;
}

/** 记录「这一集已答对」（只有答对才会走到这里）；重复提交幂等。 */
export async function createStoryQuizPass(childId: number, chapterId: string): Promise<void> {
  await getDb().execute({
    sql: `INSERT OR IGNORE INTO story_quiz (child_id, chapter_id) VALUES (?, ?)`,
    args: [childId, chapterId],
  });
}

/** 这个孩子是否已答对这一集（捕捉的前置条件）。 */
export async function hasAnsweredStoryQuiz(childId: number, chapterId: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM story_quiz WHERE child_id = ? AND chapter_id = ?',
    args: [childId, chapterId],
  });
  return res.rows.length > 0;
}

/* ------------------------------- 进度汇总 ------------------------------- */

/** 已捕捉的章节 id（顺序即插入顺序，前端只用来做包含判断）。 */
export async function getCapturedChapterIds(childId: number): Promise<string[]> {
  const res = await getDb().execute({
    sql: 'SELECT chapter_id FROM story_progress WHERE child_id = ?',
    args: [childId],
  });
  return res.rows.map((r) => String(r.chapter_id));
}

/** 已读完故事的章节 id（捕捉前必须先读）。 */
export async function getReadChapterIds(childId: number): Promise<string[]> {
  const res = await getDb().execute({
    sql: 'SELECT chapter_id FROM story_read WHERE child_id = ?',
    args: [childId],
  });
  return res.rows.map((r) => String(r.chapter_id));
}

/** 已答对小问题的章节 id（读完故事还要答对，才能捕捉萌可）。 */
export async function getQuizPassedChapterIds(childId: number): Promise<string[]> {
  const res = await getDb().execute({
    sql: 'SELECT chapter_id FROM story_quiz WHERE child_id = ?',
    args: [childId],
  });
  return res.rows.map((r) => String(r.chapter_id));
}

/** 捕捉券余额 = total - used；没有票据记录时按 0（剧情解锁下一集需消耗）。 */
export async function getCaptureTicketBalance(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COALESCE(total,0) AS total, COALESCE(used,0) AS used FROM capture_tickets WHERE child_id = ?',
    args: [childId],
  });
  return res.rows.length ? Number(res.rows[0].total) - Number(res.rows[0].used) : 0;
}

/* --------------------------------- 捕捉 --------------------------------- */

/** 这个孩子是否已捕捉过这一集（顺序解锁检查用）。 */
export async function hasCapturedChapter(childId: number, chapterId: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM story_progress WHERE child_id = ? AND chapter_id = ?',
    args: [childId, chapterId],
  });
  return res.rows.length > 0;
}

/**
 * 写入捕捉进度，返回受影响行数：
 * 0 表示这一集已经领过（幂等靠 (child_id, chapter_id) 唯一约束），由路由回 409 already。
 */
export async function createStoryProgress(childId: number, chapterId: string): Promise<number> {
  const res = await getDb().execute({
    sql: `INSERT OR IGNORE INTO story_progress (child_id, chapter_id) VALUES (?, ?)`,
    args: [childId, chapterId],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 确保孩子有票据行（没有就建 0/0），后续扣票才能命中。 */
export async function ensureCaptureTicketRow(childId: number): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO capture_tickets (child_id, total, used) VALUES (?, 0, 0)
          ON CONFLICT(child_id) DO NOTHING`,
    args: [childId],
  });
}

/**
 * 扣一张捕捉券，返回受影响行数：
 * 0 表示余额不足（used < total 不成立），由路由整体 ROLLBACK 并回 409 no_ticket。
 */
export async function consumeCaptureTicket(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE capture_tickets SET used = used + 1 WHERE child_id = ? AND used < total',
    args: [childId],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 萌可入城堡（已拥有则只把状态改回 resident / mood 3）。 */
export async function upsertOwnedMoko(childId: number, mokoKey: string): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO moko_owned (child_id, moko_key, subject, stage, stage_at, mood, status)
          VALUES (?, ?, NULL, 'obtained', CURRENT_TIMESTAMP, 3, 'resident')
          ON CONFLICT(child_id, moko_key) DO UPDATE SET status = 'resident', mood = 3`,
    args: [childId, mokoKey],
  });
}

/** 捕捉成功的积分入账（只在「新捕捉」分支调用，避免重复领奖）。 */
export async function createCaptureCompletion(
  childId: number,
  points: number,
  source: string
): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO completions (child_id, points, source) VALUES (?, ?, ?)',
    args: [childId, points, source],
  });
}

/** 事务收尾口径：commit=true → COMMIT，false → ROLLBACK。 */
export interface StoryTxOutcome<T> {
  /** 是否提交这段事务；票据不足等半途失败必须给 false，否则会留下可复用的半条进度。 */
  commit: boolean;
  value: T;
}

/**
 * 在「写锁 + BEGIN IMMEDIATE … COMMIT/ROLLBACK」边界内执行一组捕捉写操作。
 * 回调内部只能做事务内的事（含 logGrowthEvent）；异常一律 ROLLBACK 后原样抛出。
 */
export async function runStoryCaptureTransaction<T>(
  fn: () => Promise<StoryTxOutcome<T>>
): Promise<T> {
  return withWriteLock(async () => {
    const db = getDb();
    await db.execute('BEGIN IMMEDIATE');
    try {
      const outcome = await fn();
      await db.execute(outcome.commit ? 'COMMIT' : 'ROLLBACK');
      return outcome.value;
    } catch (e) {
      await db.execute('ROLLBACK');
      throw e;
    }
  });
}
