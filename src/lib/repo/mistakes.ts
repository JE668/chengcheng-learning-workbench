import { getDb } from '@/lib/db';

export type RawRow = Record<string, unknown>;

/** 错题列表查询（家长端 /mistakes）：按科目/模块过滤，未解决优先。 */
export async function queryMistakes(
  childId: number,
  filters: { subject?: string; module?: string } = {}
): Promise<RawRow[]> {
  const where: string[] = ['child_id = ?'];
  const args: (string | number)[] = [childId];
  if (filters.subject) {
    where.push('subject = ?');
    args.push(filters.subject);
  }
  if (filters.module) {
    where.push('source_module = ?');
    args.push(filters.module);
  }
  const res = await getDb().execute({
    sql: `SELECT * FROM mistakes WHERE ${where.join(' AND ')} ORDER BY resolved ASC, created_at DESC`,
    args,
  });
  return res.rows as unknown as RawRow[];
}
