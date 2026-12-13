/**
 * 任务查询（RSC 页面专用，只读）。
 *
 * 原先首页与「我的任务」页各自把 SQL 写在 page.tsx 里，两处口径必须一致却没地方保证：
 * 孩子能看到哪些任务 = 全家任务（assigned_to IS NULL）+ 指派给自己的。
 * 现在口径只写一次，页面只负责渲染。
 */
import { getDb } from '@/lib/db-core';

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
