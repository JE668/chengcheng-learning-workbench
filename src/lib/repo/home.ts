import { getDb } from '@/lib/db';
import { LOCAL_DAY_COL } from '@/lib/date';

/** 首页用的只读查询（RSC 内嵌 SQL 收敛到这一层）。 */

/** 今天已确认打卡的学科。 */
export async function getTodayCheckedSubjects(childId: number, day: string): Promise<string[]> {
  const res = await getDb().execute({
    sql: 'SELECT subject FROM daily_checkins WHERE child_id = ? AND day = ? AND status = ?',
    args: [childId, day, 'confirmed'],
  });
  return res.rows.map((r) => String(r.subject));
}

/** 今天有哪些学习来源（游戏/模块）被完成过——用于「今天玩了几个游戏」。 */
export async function getTodayGameSourceCount(childId: number, day: string): Promise<number> {
  const res = await getDb().execute({
    sql: `SELECT DISTINCT source FROM completions WHERE child_id = ? AND ${LOCAL_DAY_COL} = ? AND source IS NOT NULL`,
    args: [childId, day],
  });
  return res.rows.length;
}
