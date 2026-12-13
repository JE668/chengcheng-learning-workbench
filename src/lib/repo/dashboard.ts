import { getDb } from '@/lib/db';

/** 家长看板用的只读统计（RSC 内嵌 SQL 收敛到这一层）。 */

export async function getOwnedMokoCount(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) as n FROM moko_owned WHERE child_id = ?',
    args: [childId],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/** 该孩子可见的任务（全家 NULL + 指派给自己的）总数与已完成数。 */
export async function getTaskCompletionStats(
  childId: number
): Promise<{ total: number; done: number }> {
  const res = await getDb().execute({
    sql: `SELECT COUNT(*) AS n,
              SUM(CASE WHEN EXISTS (
                SELECT 1 FROM completions c WHERE c.task_id = tasks.id AND c.child_id = ?
              ) THEN 1 ELSE 0 END) AS done
          FROM tasks WHERE assigned_to IS NULL OR assigned_to = ?`,
    args: [childId, childId],
  });
  return {
    total: Number(res.rows[0]?.n ?? 0),
    done: Number(res.rows[0]?.done ?? 0),
  };
}

export async function getPublishedTaskCount(): Promise<number> {
  const res = await getDb().execute({ sql: 'SELECT COUNT(*) as n FROM tasks', args: [] });
  return Number(res.rows[0]?.n ?? 0);
}

export async function getPendingRedemptionCount(): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) as n FROM redemptions WHERE status = ?',
    args: ['pending'],
  });
  return Number(res.rows[0]?.n ?? 0);
}

export async function getCompletedCount(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) as n FROM completions WHERE child_id = ?',
    args: [childId],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/** 今天已确认打卡的学科（3 科全到即当天完成）。 */
export async function getTodayCheckinSubjects(childId: number): Promise<string[]> {
  const res = await getDb().execute({
    sql: "SELECT subject FROM daily_checkins WHERE child_id = ? AND day = date('now','localtime') AND status = 'confirmed'",
    args: [childId],
  });
  return res.rows.map((r) => String(r.subject));
}

export interface TimeGlassRequest {
  id: number;
  text: string;
  createdAt: string;
}

/** 待家长审批的时光沙漏申请（wishes 里以 ⏳ 开头的待审条目）。 */
export async function getPendingTimeGlassRequests(childId: number): Promise<TimeGlassRequest[]> {
  const res = await getDb().execute({
    sql: "SELECT id, text, created_at FROM wishes WHERE child_id = ? AND text LIKE '⏳%' AND status = 'pending' ORDER BY created_at DESC",
    args: [childId],
  });
  return res.rows.map((r) => ({
    id: Number(r.id),
    text: String(r.text),
    createdAt: String(r.created_at ?? ''),
  }));
}
