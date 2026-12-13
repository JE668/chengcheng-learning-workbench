import { getDb } from '@/lib/db';
import { LOCAL_DAY_COL } from '@/lib/date';

/** 学习记录/看板用的只读查询（RSC 内嵌 SQL 收敛到这一层）。 */

export interface CompletionRow {
  id: number;
  taskId: number | null;
  taskTitle: string | null;
  points: number;
  source: string | null;
  createdAt: string;
}

export async function getRecentCompletions(childId: number, limit = 30): Promise<CompletionRow[]> {
  const res = await getDb().execute({
    sql: `SELECT c.*, t.title as task_title FROM completions c LEFT JOIN tasks t ON c.task_id = t.id
          WHERE c.child_id = ? ORDER BY c.created_at DESC LIMIT ?`,
    args: [childId, limit],
  });
  return res.rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: Number(r.id),
      taskId: r.task_id == null ? null : Number(r.task_id),
      taskTitle: r.task_title == null ? null : String(r.task_title),
      points: Number(r.points ?? 0),
      source: r.source == null ? null : String(r.source),
      createdAt: String(r.created_at ?? ''),
    };
  });
}

export interface RedemptionRow {
  id: number;
  rewardName: string;
  cost: number;
  status: string;
  createdAt: string;
}

export async function getRecentRedemptions(childId: number, limit = 10): Promise<RedemptionRow[]> {
  const res = await getDb().execute({
    sql: 'SELECT * FROM redemptions WHERE child_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [childId, limit],
  });
  return res.rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: Number(r.id),
      rewardName: String(r.reward_name ?? ''),
      cost: Number(r.cost ?? 0),
      status: String(r.status ?? ''),
      createdAt: String(r.created_at ?? ''),
    };
  });
}

/** 按本地日聚合积分（day -> points）。传进来的 sinceDay 必须是 dateStr() 出来的本地日。 */
export async function getPointsByDay(
  childId: number,
  sinceDay: string
): Promise<Map<string, number>> {
  const res = await getDb().execute({
    sql: `SELECT ${LOCAL_DAY_COL} as day, COALESCE(SUM(points), 0) as pts
          FROM completions WHERE child_id = ? AND ${LOCAL_DAY_COL} >= ? GROUP BY day ORDER BY day`,
    args: [childId, sinceDay],
  });
  const map = new Map<string, number>();
  for (const r of res.rows) map.set(String(r.day), Number(r.pts ?? 0));
  return map;
}

/** 打卡日 -> 已确认的学科集合（学习记录日历用）。 */
export async function getCheckinSubjectsByDay(
  childId: number,
  sinceDay: string
): Promise<Map<string, Set<string>>> {
  const res = await getDb().execute({
    sql: "SELECT day, subject FROM daily_checkins WHERE child_id = ? AND day >= ? AND status = 'confirmed'",
    args: [childId, sinceDay],
  });
  const map = new Map<string, Set<string>>();
  for (const r of res.rows) {
    const day = String(r.day);
    if (!map.has(day)) map.set(day, new Set());
    map.get(day)!.add(String(r.subject));
  }
  return map;
}

/** 有未解决「捣蛋鬼」的日期集合。 */
export async function getUnresolvedTroubleDays(
  childId: number,
  sinceDay: string
): Promise<Set<string>> {
  const res = await getDb().execute({
    sql: 'SELECT DISTINCT day FROM troublemakers WHERE child_id = ? AND day >= ? AND resolved = 0',
    args: [childId, sinceDay],
  });
  return new Set(res.rows.map((r) => String(r.day)));
}
