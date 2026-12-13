import { getDb } from '@/lib/db';
import { LOCAL_DAY_COL } from '@/lib/date';

/** 家长周报页的聚合查询（RSC 内嵌 SQL 收敛到这一层）。 */

export interface DayAggregate {
  rows: { day: unknown; total?: unknown; n?: unknown; completed?: unknown; minutes?: unknown }[];
}

export interface WeekAggregates {
  daily: { rows: { day: unknown; total: unknown }[] };
  checkins: { rows: { day: unknown; n: unknown }[] };
  practices: { rows: { day: unknown; completed: unknown }[] };
  studyTime: { rows: { day: unknown; minutes: unknown }[] };
  resolvedCount: number;
}

/** 本周（ws~we 两个本地日字符串）的积分/打卡/一练/学习时长聚合。旧表缺失按空集。 */
export async function getWeekAggregates(
  childId: number,
  ws: string,
  we: string
): Promise<WeekAggregates> {
  const db = getDb();
  const [dailyRes, checkinRes, practiceRes, studyRes, resolvedRes] = await Promise.all([
    db.execute({
      sql: `SELECT ${LOCAL_DAY_COL} as day, SUM(c.points) as total
        FROM completions c WHERE c.child_id = ? AND ${LOCAL_DAY_COL} BETWEEN ? AND ?
        GROUP BY ${LOCAL_DAY_COL} ORDER BY day DESC`,
      args: [childId, ws, we],
    }),
    db.execute({
      sql: `SELECT day, COUNT(*) as n FROM daily_checkins WHERE child_id = ? AND day BETWEEN ? AND ? AND status = 'confirmed' GROUP BY day`,
      args: [childId, ws, we],
    }),
    db.execute({
      sql: `SELECT day, completed FROM daily_practice WHERE child_id = ? AND day BETWEEN ? AND ? ORDER BY day DESC`,
      args: [childId, ws, we],
    }),
    // 本周学习时长（心跳统计）：分钟/天。旧库无表时为 0，不阻塞报告页。
    db
      .execute({
        sql: `SELECT day, minutes FROM study_sessions WHERE child_id = ? AND day BETWEEN ? AND ? ORDER BY day DESC`,
        args: [childId, ws, we],
      })
      .catch(() => ({ rows: [] as { day: unknown; minutes: unknown }[] })),
    db.execute({
      sql: 'SELECT COUNT(*) n FROM mistakes WHERE child_id = ? AND resolved = 1',
      args: [childId],
    }),
  ]);
  return {
    daily: dailyRes as unknown as WeekAggregates['daily'],
    checkins: checkinRes as unknown as WeekAggregates['checkins'],
    practices: practiceRes as unknown as WeekAggregates['practices'],
    studyTime: studyRes as unknown as WeekAggregates['studyTime'],
    resolvedCount: Number(resolvedRes.rows[0]?.n ?? 0),
  };
}

/** 按学科/题型统计错题数与未解决数（家长周报薄弱点）。 */
export async function getMistakeSubjectKindStats(
  childId: number
): Promise<{ subject: unknown; kind: unknown; n: unknown; unsolved: unknown }[]> {
  const res = await getDb().execute({
    sql: `SELECT subject, kind, COUNT(*) n,
               SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) as unsolved
        FROM mistakes WHERE child_id = ? GROUP BY subject, kind ORDER BY unsolved DESC`,
    args: [childId],
  });
  return res.rows as unknown as {
    subject: unknown;
    kind: unknown;
    n: unknown;
    unsolved: unknown;
  }[];
}
