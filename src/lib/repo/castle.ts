/**
 * 城堡（castle）道具与时光沙漏申请的 SQL 收敛层。
 *
 * 原先散在三个路由里：
 *   - app/api/castle/gift-item          家长赠送道具（inventory + growth_events 同事务）
 *   - app/api/castle/request-timeglass  孩子发起申请 / 家长查看待审批（wishes 表，text 前缀 ⏳ 标记）
 *   - app/api/castle/approve-timeglass  家长批准或拒绝（原子状态守卫 + 补打卡同事务）
 * 三条路由共用同一张 wishes 表与同一套「pending 才能被处理」纪律，
 * 收敛到这里后路由只保留身份校验、日期校验、文案与推送。
 *
 * 事务：手写 BEGIN IMMEDIATE + 进程内写锁（理由见 repo/story.ts 与 db-core.withWriteLock）。
 */
import { getDb, withWriteLock } from '@/lib/db';

/** 时光沙漏申请的文本前缀：wishes 表用它区分「沙漏申请」与普通愿望。 */
export const TIMEGLASS_WISH_PREFIX = '⏳';

/* ------------------------------- 背包道具 ------------------------------- */

/** 背包加一件道具（没有该行就建 1 件，已有则累加）。 */
export async function addInventoryItem(childId: number, itemKey: string, qty = 1): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO inventory (child_id, item_key, qty) VALUES (?, ?, ?) ON CONFLICT(child_id, item_key) DO UPDATE SET qty = qty + ?',
    args: [childId, itemKey, qty, qty],
  });
}

/** 背包里某件道具的数量（没有该行按 0）。 */
export async function getInventoryQty(childId: number, itemKey: string): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COALESCE(qty,0) AS qty FROM inventory WHERE child_id = ? AND item_key = ?',
    args: [childId, itemKey],
  });
  return res.rows.length ? Number(res.rows[0].qty) : 0;
}

/** 成长日记里记一条「收到道具」（与背包写入同事务，理由见 gift-item 路由注释）。 */
export async function createGiftGrowthEvent(
  childId: number,
  emoji: string,
  title: string,
  desc: string
): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO growth_events (child_id, day, type, emoji, title, desc) VALUES (?, date('now','localtime'), 'gift', ?, ?, ?)`,
    args: [childId, emoji, title, desc],
  });
}

/* ----------------------------- 时光沙漏申请 ----------------------------- */

/** 孩子当前是否已有待审批的沙漏申请；有则返回那一条的文本（用于区分「同一天重复」与「已有别的日期」）。 */
export async function findPendingTimeGlassWish(
  childId: number
): Promise<{ id: number; text: string } | null> {
  const res = await getDb().execute({
    sql: "SELECT id, text FROM wishes WHERE child_id = ? AND text LIKE '⏳%' AND status = 'pending'",
    args: [childId],
  });
  if (!res.rows.length) return null;
  return { id: Number(res.rows[0].id), text: String(res.rows[0].text) };
}

export interface TimeGlassRequestRow {
  id: number;
  childId: number;
  text: string;
  createdAt: string;
}

/** 家长端看板：这个孩子所有待审批的沙漏申请（新→旧）。 */
export async function getPendingTimeGlassWishes(childId: number): Promise<TimeGlassRequestRow[]> {
  const res = await getDb().execute({
    sql: "SELECT id, child_id, text, created_at FROM wishes WHERE child_id = ? AND text LIKE '⏳%' AND status = 'pending' ORDER BY created_at DESC",
    args: [childId],
  });
  return res.rows.map((r) => ({
    id: Number(r.id),
    childId: Number(r.child_id),
    text: String(r.text),
    createdAt: String(r.created_at ?? ''),
  }));
}

/** 孩子发起一条沙漏申请（status 固定 pending，由家长审批流转）。 */
export async function createTimeGlassWish(childId: number, text: string): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO wishes (child_id, text, status) VALUES (?, ?, ?)',
    args: [childId, text, 'pending'],
  });
}

export interface TimeGlassWishRow {
  id: number;
  childId: number;
  text: string;
  status: string;
}

/** 取一条属于该孩子的沙漏申请（越权防护：child_id 条件不可省）。不存在返回 null。 */
export async function getTimeGlassWish(
  wishId: number,
  childId: number
): Promise<TimeGlassWishRow | null> {
  const res = await getDb().execute({
    sql: "SELECT id, child_id, text, status FROM wishes WHERE id = ? AND child_id = ? AND text LIKE '⏳%'",
    args: [wishId, childId],
  });
  if (!res.rows.length) return null;
  const r = res.rows[0];
  return {
    id: Number(r.id),
    childId: Number(r.child_id),
    text: String(r.text),
    status: String(r.status),
  };
}

/**
 * 原子占位：把 pending 的申请改成 fulfilled，返回受影响行数。
 * 0 表示已被并发请求处理过（双击「批准」只生效一次），由路由回 400。
 */
export async function claimWishFulfilled(wishId: number): Promise<number> {
  const res = await getDb().execute({
    sql: "UPDATE wishes SET status = 'fulfilled' WHERE id = ? AND status = 'pending'",
    args: [wishId],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 拒绝申请（同样的原子守卫口径，返回受影响行数）。 */
export async function claimWishRejected(wishId: number): Promise<number> {
  const res = await getDb().execute({
    sql: "UPDATE wishes SET status = 'rejected' WHERE id = ? AND status = 'pending'",
    args: [wishId],
  });
  return Number(res.rowsAffected ?? 0);
}

/* --------------------------------- 事务 --------------------------------- */

/** 事务收尾口径：commit=true → COMMIT，false → ROLLBACK。 */
export interface CastleTxOutcome<T> {
  commit: boolean;
  value: T;
}

/** 在「写锁 + BEGIN IMMEDIATE … COMMIT/ROLLBACK」边界内执行一组城堡写操作。 */
export async function runCastleTransaction<T>(fn: () => Promise<CastleTxOutcome<T>>): Promise<T> {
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
