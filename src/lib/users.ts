import { User } from './types';
import { getDb } from './db-core';

/** 取某个家长名下的所有孩子（按 id 升序）。 */
export async function getChildrenOfParent(parentId: number): Promise<User[]> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT id, username, role, display_name FROM users WHERE parent_id = ? ORDER BY id',
    args: [parentId],
  });
  return res.rows.map((r) => ({
    id: Number(r.id),
    username: String(r.username),
    role: 'child' as const,
    displayName: String(r.display_name),
  }));
}

/** 取家长当前选中的孩子 id；若无选中或选中无效，回退到名下第一个孩子。 */
export async function getSelectedChildId(parentId: number): Promise<number | null> {
  const db = getDb();
  const p = await db.execute({
    sql: 'SELECT selected_child_id FROM users WHERE id = ?',
    args: [parentId],
  });
  const sel = p.rows.length ? p.rows[0].selected_child_id : null;
  const children = await getChildrenOfParent(parentId);
  if (!children.length) return null;
  if (sel != null && children.some((c) => c.id === Number(sel))) return Number(sel);
  return children[0].id;
}

/**
 * 解析「当前要操作的孩子 id」：
 * - 传入 child 用户 → 自己；
 * - 传入 parent 用户 → 其选中的孩子（多娃切换支点）；
 * - 未传用户 → null（调用方据此回 401，绝不回退到「全局第一个孩子」造成越权）。
 * 所有按孩子隔离的查询都应走这里，多娃扩展只改本函数即可全站生效。
 */
export async function getChildId(user?: User | null): Promise<number | null> {
  if (user && user.role === 'child') return user.id;
  if (user && user.role === 'parent') return getSelectedChildId(user.id);
  return null;
}

export async function getChildPoints(childId: number): Promise<number> {
  const db = getDb();
  const earned = await db.execute({
    sql: 'SELECT COALESCE(SUM(points),0) AS total FROM completions WHERE child_id = ?',
    args: [childId],
  });
  const spent = await db.execute({
    sql: 'SELECT COALESCE(SUM(cost),0) AS total FROM redemptions WHERE child_id = ? AND status IN (?, ?)',
    args: [childId, 'pending', 'approved'],
  });
  return Number(earned.rows[0]?.total ?? 0) - Number(spent.rows[0]?.total ?? 0);
}

/** 取孩子显示名（孩子不存在时用 fallback）。展示用查询已有多处手写，统一走这里。 */
export async function getChildName(childId: number, fallback = '小朋友'): Promise<string> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT display_name FROM users WHERE id = ?',
    args: [childId],
  });
  const name = res.rows[0]?.display_name;
  return name == null ? fallback : String(name);
}

/** 取 users.cert_pref 的原始值（JSON 字符串或 null）。解析交给 src/lib/cert.ts 的 parsePref。 */
export async function getCertPref(childId: number): Promise<unknown> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT cert_pref FROM users WHERE id = ?',
    args: [childId],
  });
  return res.rows[0]?.cert_pref ?? null;
}

/**
 * 奖状/报表需要的「孩子档案」三件套：id、显示名、cert_pref。
 * 之前 reports/page.tsx 直接 SELECT * 只为拿这三个字段，顺手把密码哈希也读进了 RSC。
 */
export async function getChildProfile(
  childId: number
): Promise<{ id: number; name: string; certPref: unknown } | null> {
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT id, display_name, cert_pref FROM users WHERE id = ?',
    args: [childId],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.display_name ?? '小朋友'),
    certPref: row.cert_pref ?? null,
  };
}
