/**
 * 练习（practice）域的 SQL 收敛层：每日一练重置、错题本、算法模块进度/错题、学习时长心跳。
 *
 * 原先散在五个路由里：
 *   - app/api/daily-practice/reset  扣沙漏 + 重置当天一练
 *   - app/api/mistakes             错题列表 / 计数 / 记录（含去重刷新）
 *   - app/api/algorithm-mistakes   算法错题列表 / 批量掌握标记
 *   - app/api/algorithm-progress   关卡进度 UPSERT + 错题累计 + 掌握标记
 *   - app/api/study-session        学习时长心跳 UPSERT
 * 路由只保留鉴权、入参校验、星级计算与文案。
 *
 * 事务：daily-practice/reset 与 algorithm-progress 需要「扣减+重置」「三段写」原子，
 * 由调用方 withWriteLock + BEGIN IMMEDIATE 包裹；本模块只提供语句。
 */
import { getDb, withWriteLock } from '@/lib/db';

/* ----------------------------- 每日一练重置 ----------------------------- */

/** 减一件沙漏，返回受影响行数（0 = 没有库存）。`AND qty > 0` 是并发下的最后一道闸门。 */
export async function consumeTimeGlass(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE inventory SET qty = qty - 1 WHERE child_id = ? AND item_key = ? AND qty > 0',
    args: [childId, 'timeglass'],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 今天这一练是否已完成（completed=1）。没有记录按「未完成」。 */
export async function isDailyPracticeCompleted(childId: number, day: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT completed FROM daily_practice WHERE child_id = ? AND day = ?',
    args: [childId, day],
  });
  return res.rows.length > 0 && Number(res.rows[0].completed) === 1;
}

/** 重置当天一练：清空 completed/correct，换成新生成的题目。 */
export async function resetDailyPractice(
  childId: number,
  day: string,
  total: number,
  questions: unknown
): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE daily_practice SET completed = 0, correct = 0, total = ?, questions = ? WHERE child_id = ? AND day = ?',
    args: [total, JSON.stringify(questions), childId, day],
  });
}

/* -------------------------------- 错题本 -------------------------------- */

/** 今天到期要复习的错题数量（徽标用，只回 COUNT）。 */
export async function getDueMistakeCount(childId: number, today: string): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) as n FROM mistakes WHERE child_id = ? AND resolved = 0 AND next_review <= ?',
    args: [childId, today],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/** 今天到期要复习的错题（完整行，含 answer/wrong 等列）。 */
export async function getDueMistakes(
  childId: number,
  today: string
): Promise<Record<string, unknown>[]> {
  const res = await getDb().execute({
    sql: 'SELECT * FROM mistakes WHERE child_id = ? AND resolved = 0 AND next_review <= ? ORDER BY next_review',
    args: [childId, today],
  });
  return res.rows as unknown as Record<string, unknown>[];
}

/** 未解决错题总数（家长端/统计用）。 */
export async function getUnresolvedMistakeCount(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) as n FROM mistakes WHERE child_id = ? AND resolved = 0',
    args: [childId],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/** 找一条「同一道题」的未解决记录（用于记录错题时去重刷新）。 */
export async function findOpenMistake(
  childId: number,
  subject: string,
  prompt: string,
  answer: string
): Promise<number | null> {
  const res = await getDb().execute({
    sql: 'SELECT id FROM mistakes WHERE child_id = ? AND subject = ? AND prompt = ? AND answer = ? AND resolved = 0 LIMIT 1',
    args: [childId, subject, prompt, answer],
  });
  return res.rows.length ? Number(res.rows[0].id) : null;
}

/** 已有未解决记录时刷新：换错误答案、复习间隔归 1 天、reps 归零。 */
export interface RefreshMistakeInput {
  id: number;
  wrong: string | null;
  nextReview: string;
  sourceModule: string | null;
  chapter: string | null;
  errorType: string | null;
}

export async function refreshMistake(input: RefreshMistakeInput): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE mistakes SET wrong = ?, next_review = ?, interval_days = 1, reps = 0, source_module = ?, chapter = ?, error_type = COALESCE(?, error_type) WHERE id = ?',
    args: [
      input.wrong,
      input.nextReview,
      input.sourceModule,
      input.chapter,
      input.errorType,
      input.id,
    ],
  });
}

export interface InsertMistakeInput {
  childId: number;
  subject: string;
  kind: string;
  prompt: string;
  answer: string;
  wrong: string | null;
  sourceModule: string | null;
  chapter: string | null;
  errorType: string | null;
  nextReview: string;
}

/** 新建一条错题记录（复习间隔从 1 天起）。 */
export async function insertMistake(input: InsertMistakeInput): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO mistakes (child_id, subject, kind, prompt, answer, wrong, source_module, chapter, error_type, next_review, interval_days) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
    args: [
      input.childId,
      input.subject,
      input.kind,
      input.prompt,
      input.answer,
      input.wrong,
      input.sourceModule,
      input.chapter,
      input.errorType,
      input.nextReview,
    ],
  });
}

/* ------------------------------ 算法进度 ------------------------------ */

export interface AlgorithmProgressRow {
  topicId: string;
  level: number;
  correctCount: number;
  totalCount: number;
  bestStars: number;
  completedAt: string | null;
}

/** 某孩子所有算法关卡进度（按主题、关卡排序）。 */
export async function getAlgorithmProgressRows(childId: number): Promise<AlgorithmProgressRow[]> {
  const res = await getDb().execute({
    sql: `SELECT topic_id, level, correct_count, total_count, best_stars, completed_at
          FROM algorithm_progress
          WHERE child_id = ?
          ORDER BY topic_id, level`,
    args: [childId],
  });
  return res.rows.map((row) => ({
    topicId: String(row.topic_id),
    level: Number(row.level),
    correctCount: Number(row.correct_count),
    totalCount: Number(row.total_count),
    bestStars: Number(row.best_stars),
    completedAt: row.completed_at ? String(row.completed_at) : null,
  }));
}

export interface AlgorithmMistakeRow {
  id: number;
  topicId: string;
  level: number;
  questionId: string;
  wrongCount: number;
  /** 已折算到服务器本地时间的 last_wrong_at（SQLite CURRENT_TIMESTAMP 是 UTC）。 */
  lastWrongAt: string;
  isMastered: boolean;
}

/** 算法错题列表，可按主题 / 掌握状态过滤。 */
export async function getAlgorithmMistakes(
  childId: number,
  filters: { topicId?: string | null; mastered?: '0' | '1' | 'all' | null }
): Promise<AlgorithmMistakeRow[]> {
  // last_wrong_at 是 SQLite CURRENT_TIMESTAMP（UTC）：客户端直接 toLocaleDateString
  // 会把 00:00–08:00 的记录显示成前一天（东八区）。SQL 侧折算到服务器本地时间。
  let sql = `SELECT id, topic_id, level, question_id, wrong_count,
                    DATETIME(last_wrong_at, 'localtime') AS last_wrong_at_local, is_mastered
             FROM algorithm_mistakes WHERE child_id = ?`;
  const args: (number | string | null)[] = [childId];

  if (filters.topicId) {
    sql += ' AND topic_id = ?';
    args.push(filters.topicId);
  }
  if (filters.mastered === '0') {
    sql += ' AND is_mastered = 0';
  } else if (filters.mastered === '1') {
    sql += ' AND is_mastered = 1';
  }

  sql += ' ORDER BY topic_id, level, id';

  const res = await getDb().execute({ sql, args });
  return res.rows.map((row) => ({
    id: Number(row.id),
    topicId: String(row.topic_id),
    level: Number(row.level),
    questionId: String(row.question_id),
    wrongCount: Number(row.wrong_count),
    lastWrongAt: String(row.last_wrong_at_local ?? row.last_wrong_at),
    isMastered: Number(row.is_mastered) === 1,
  }));
}

/** 批量标记/取消标记「已掌握」；返回真正被更新的条数（不是上报条数）。 */
export async function setAlgorithmMistakesMastered(
  childId: number,
  ids: number[],
  mastered: boolean
): Promise<number> {
  const placeholders = ids.map(() => '?').join(',');
  const res = await getDb().execute({
    sql: `UPDATE algorithm_mistakes SET is_mastered = ?, wrong_count = CASE WHEN ? THEN 0 ELSE wrong_count END
          WHERE child_id = ? AND id IN (${placeholders})`,
    args: [mastered ? 1 : 0, mastered ? 1 : 0, childId, ...ids],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 关卡进度 UPSERT：只保留更高的答对数与星级，时间戳覆盖为本次。 */
export async function upsertAlgorithmProgress(
  childId: number,
  topicId: string,
  level: number,
  correctCount: number,
  totalCount: number,
  stars: number
): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO algorithm_progress (child_id, topic_id, level, correct_count, total_count, best_stars, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(child_id, topic_id, level) DO UPDATE SET
        correct_count = CASE WHEN excluded.correct_count > algorithm_progress.correct_count THEN excluded.correct_count ELSE algorithm_progress.correct_count END,
        best_stars = CASE WHEN excluded.best_stars > algorithm_progress.best_stars THEN excluded.best_stars ELSE algorithm_progress.best_stars END,
        completed_at = CURRENT_TIMESTAMP`,
    args: [childId, topicId, level, correctCount, totalCount, stars, stars],
  });
}

/** 累计一道错题（已存在则 wrong_count+1 并回到未掌握）。 */
export async function recordAlgorithmMistake(
  childId: number,
  topicId: string,
  level: number,
  questionId: string
): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO algorithm_mistakes (child_id, topic_id, level, question_id, wrong_count, last_wrong_at)
          VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
          ON CONFLICT(child_id, topic_id, level, question_id) DO UPDATE SET
            wrong_count = wrong_count + 1,
            last_wrong_at = CURRENT_TIMESTAMP,
            is_mastered = 0`,
    args: [childId, topicId, level, questionId],
  });
}

/** 本关之前有错题记录的 question_id 列表（与本次答对集合比对，用于标记已掌握）。 */
export async function getAlgorithmLevelMistakeIds(
  childId: number,
  topicId: string,
  level: number
): Promise<string[]> {
  const res = await getDb().execute({
    sql: `SELECT question_id FROM algorithm_mistakes WHERE child_id = ? AND topic_id = ? AND level = ?`,
    args: [childId, topicId, level],
  });
  return res.rows.map((r) => String(r.question_id));
}

/** 把本关中这次答对的旧错题标记为已掌握（wrong_count 归零）。 */
export async function markAlgorithmMistakesMastered(
  childId: number,
  topicId: string,
  level: number,
  questionIds: string[]
): Promise<void> {
  if (!questionIds.length) return;
  await getDb().execute({
    sql: `UPDATE algorithm_mistakes
      SET is_mastered = 1, wrong_count = 0
      WHERE child_id = ? AND topic_id = ? AND level = ?
      AND question_id IN (${questionIds.map(() => '?').join(',')})`,
    args: [childId, topicId, level, ...questionIds],
  });
}

/* ------------------------------ 学习时长 ------------------------------ */

/** 事务收尾口径：commit=true → COMMIT，false → ROLLBACK。 */
export interface PracticeTxOutcome<T> {
  commit: boolean;
  value: T;
}

/** 在「写锁 + BEGIN IMMEDIATE … COMMIT/ROLLBACK」边界内执行一组练习写操作。 */
export async function runPracticeTransaction<T>(
  fn: () => Promise<PracticeTxOutcome<T>>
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

/**
 * 学习时长心跳累加：单条 UPSERT 本身原子（不需要写锁），
 * 单日上限由 maxMinutes 兜住（到顶不再累加）。
 */
export async function upsertStudyMinutes(
  childId: number,
  day: string,
  minutes: number,
  maxMinutes: number
): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO study_sessions (child_id, day, minutes, updated_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(child_id, day) DO UPDATE SET
            minutes = MIN(minutes + ?, ?),
            updated_at = CURRENT_TIMESTAMP`,
    args: [childId, day, minutes, minutes, maxMinutes],
  });
}
