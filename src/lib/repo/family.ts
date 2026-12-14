/**
 * 家庭（family）域的 SQL 收敛层：孩子账号、奖状申请与偏好、星星币互赠、兑换、愿望、
 * 节假日豁免、组队挑战。
 *
 * 原先散在十几个路由里。共同点是「一切写操作都要按 parent_id / child_id 收敛」——
 * 越权（家长 A 操作家长 B 的孩子、孩子操作别人的愿望）几乎全部靠这条 WHERE 兜住，
 * 口径分散时最容易漏。收敛到这里后路由只保留鉴权、入参白名单、限流与文案。
 *
 * 事务：星星币互赠、兑换、还原出厂设置由调用方用 runFamilyTransaction 包裹。
 */
import { getDb, withWriteLock } from '@/lib/db';
import { CHILD_TABLES } from '@/lib/child-tables';

/* ------------------------------- 孩子账号 ------------------------------- */

/** 某家长名下孩子数量（新增孩子时校验上限）。 */
export async function countChildrenOfParent(parentId: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'SELECT COUNT(*) n FROM users WHERE parent_id = ?',
    args: [parentId],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/** 用户名是否已被占用（查重与 INSERT 非原子，路由仍需兜 UNIQUE 冲突）。 */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT id FROM users WHERE username = ?',
    args: [username],
  });
  return res.rows.length > 0;
}

export interface CreateChildInput {
  username: string;
  passwordHash: string;
  displayName: string;
  parentId: number;
}

/** 新建孩子账号（归属该家长）。 */
export async function createChildUser(input: CreateChildInput): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO users (username, password_hash, role, display_name, parent_id) VALUES (?, ?, ?, ?, ?)',
    args: [input.username, input.passwordHash, 'child', input.displayName, input.parentId],
  });
}

/** 家长切换「当前查看的孩子」（持久化到家长账号的 selected_child_id）。 */
export async function setSelectedChild(parentId: number, childId: number): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE users SET selected_child_id = ? WHERE id = ?',
    args: [childId, parentId],
  });
}

/** 该孩子所属家长 id（孩子视角反查家庭；没有则 null）。 */
export async function getParentIdOfChild(childId: number): Promise<number | null> {
  const res = await getDb().execute({
    sql: 'SELECT parent_id FROM users WHERE id = ?',
    args: [childId],
  });
  if (!res.rows.length) return null;
  const pid = Number(res.rows[0].parent_id ?? 0);
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

export interface ChildBasic {
  id: number;
  displayName: string;
  parentId: number | null;
}

/** 取孩子的基本信息（星星币互赠需要校验「同家长」）。不存在返回 null。 */
export async function getChildBasic(childId: number): Promise<ChildBasic | null> {
  const res = await getDb().execute({
    sql: "SELECT id, display_name, parent_id FROM users WHERE id = ? AND role = 'child'",
    args: [childId],
  });
  if (!res.rows.length) return null;
  const r = res.rows[0];
  return {
    id: Number(r.id),
    displayName: String(r.display_name ?? ''),
    parentId: r.parent_id == null ? null : Number(r.parent_id),
  };
}

/** 家长的密码哈希（「还原出厂设置」需二次验证）。 */
export async function getPasswordHash(userId: number): Promise<string> {
  const res = await getDb().execute({
    sql: 'SELECT password_hash FROM users WHERE id = ?',
    args: [userId],
  });
  return String(res.rows[0]?.password_hash ?? '');
}

/** 家长改孩子密码（parent_id + username 双条件收敛，不能改别家孩子）。返回受影响行数。 */
export async function updateChildPassword(
  parentId: number,
  username: string,
  passwordHash: string
): Promise<number> {
  const res = await getDb().execute({
    sql: "UPDATE users SET password_hash = ? WHERE parent_id = ? AND username = ? AND role = 'child'",
    args: [passwordHash, parentId, username],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 保存孩子的奖状自定义（萌可 + 主题），存 users.cert_pref。 */
export async function setChildCertPref(childId: number, pref: string): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE users SET cert_pref = ? WHERE id = ?',
    args: [pref, childId],
  });
}

/** 清空孩子的奖状自定义（还原出厂设置时逐个孩子调用）。 */
export async function clearChildCertPref(childId: number): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE users SET cert_pref = NULL WHERE id = ?',
    args: [childId],
  });
}

/**
 * 清空某个孩子的某张表。表名只能来自 CHILD_TABLES 白名单（拼 SQL 前必须校验）。
 * 表不存在时抛错，由调用方决定是否跳过（旧库缺表属正常）。
 */
export async function deleteChildTableRows(childId: number, table: string): Promise<void> {
  if (!(CHILD_TABLES as readonly string[]).includes(table)) {
    throw new Error('[repo/family] 非法的表名：' + table);
  }
  await getDb().execute({
    sql: 'DELETE FROM ' + table + ' WHERE child_id = ?',
    args: [childId],
  });
}

/* ------------------------------- 奖状申请 ------------------------------- */

/** 孩子提交奖状申请（status=pending，由家长审批）。 */
export async function createCertRequest(childId: number): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO cert_requests (child_id, status) VALUES (?, 'pending')`,
    args: [childId],
  });
}

/** 家长审批奖状申请；只对当前孩子（child_id 收敛）的申请生效。返回受影响行数。 */
export async function setCertRequestStatus(
  childId: number,
  requestId: number,
  status: string
): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE cert_requests SET status = ?, decided_at = CURRENT_TIMESTAMP WHERE id = ? AND child_id = ?',
    args: [status, requestId, childId],
  });
  return Number(res.rowsAffected ?? 0);
}

/* ------------------------------- 星星币 ------------------------------- */

/** 原子扣星星币：余额不足返回 0（调用方据此回「不够啦」）。 */
export async function deductStarCoins(childId: number, amount: number): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE castle_state SET star_coins = star_coins - ? WHERE child_id = ? AND star_coins >= ?',
    args: [amount, childId, amount],
  });
  return Number(res.rowsAffected ?? 0);
}

/** 加星星币（调用前须确保 castle_state 行存在，见 castle-core.ensureCastle）。 */
export async function addStarCoins(childId: number, amount: number): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE castle_state SET star_coins = star_coins + ? WHERE child_id = ?',
    args: [amount, childId],
  });
}

/* --------------------------------- 兑换 --------------------------------- */

/** 兑换记录（孩子看自己的；家长看选中孩子的，带 child_name）。 */
export async function getRedemptions(
  childId: number,
  opts: { withChildName?: boolean } = {}
): Promise<Record<string, unknown>[]> {
  const res = opts.withChildName
    ? await getDb().execute({
        sql: `SELECT r.*, u.display_name as child_name FROM redemptions r JOIN users u ON r.child_id = u.id WHERE r.child_id = ? ORDER BY r.created_at DESC`,
        args: [childId],
      })
    : await getDb().execute({
        sql: 'SELECT * FROM redemptions WHERE child_id = ? ORDER BY created_at DESC',
        args: [childId],
      });
  return res.rows as unknown as Record<string, unknown>[];
}

/** 写入一条兑换申请（余额检查由调用方在事务内做）。 */
export async function insertRedemption(
  childId: number,
  rewardName: string,
  cost: number,
  createdBy: number
): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO redemptions (child_id, reward_name, cost, created_by) VALUES (?, ?, ?, ?)',
    args: [childId, rewardName, cost, createdBy],
  });
}

/** 家长审批兑换申请（按 child_id 收敛）。返回受影响行数。 */
export async function setRedemptionStatus(
  childId: number,
  redemptionId: number,
  status: string
): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE redemptions SET status = ? WHERE id = ? AND child_id = ?',
    args: [status, redemptionId, childId],
  });
  return Number(res.rowsAffected ?? 0);
}

/* --------------------------------- 愿望 --------------------------------- */

/** 孩子的愿望清单（新→旧，含沙漏申请与普通愿望）。 */
export async function getWishesForChild(childId: number): Promise<Record<string, unknown>[]> {
  const res = await getDb().execute({
    sql: 'SELECT * FROM wishes WHERE child_id = ? ORDER BY created_at DESC',
    args: [childId],
  });
  return res.rows as unknown as Record<string, unknown>[];
}

/** 待审批愿望数量（孩子端软上限 10 条，防灌爆家长审批列表）。 */
export async function countPendingWishes(childId: number): Promise<number> {
  const res = await getDb().execute({
    sql: "SELECT COUNT(*) AS n FROM wishes WHERE child_id = ? AND status = 'pending'",
    args: [childId],
  });
  return Number(res.rows[0]?.n ?? 0);
}

/**
 * 写入愿望，返回受影响行数。
 * 带 clientRef 时走部分唯一索引 (child_id, client_ref) 去重：重放撞上已落库的记录 → 0，
 * 调用方视为幂等成功。
 */
export async function createWish(
  childId: number,
  text: string,
  status: string,
  clientRef: string | null
): Promise<number> {
  const db = getDb();
  if (clientRef) {
    // 用无目标形式 `ON CONFLICT DO NOTHING`：任何唯一约束冲突都跳过，
    // 避免依赖「冲突目标须匹配部分索引」的版本细节（写法更稳）。
    const ins = await db.execute({
      sql: 'INSERT INTO wishes (child_id, text, status, client_ref) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING',
      args: [childId, text, status, clientRef],
    });
    return Number(ins.rowsAffected ?? 0);
  }
  const ins = await db.execute({
    sql: 'INSERT INTO wishes (child_id, text, status) VALUES (?, ?, ?)',
    args: [childId, text, status],
  });
  return Number(ins.rowsAffected ?? 0);
}

/** 家长审批愿望（approved / fulfilled；按 child_id 收敛）。返回受影响行数。 */
export async function setWishStatus(
  childId: number,
  wishId: number,
  status: string
): Promise<number> {
  const res = await getDb().execute({
    sql: 'UPDATE wishes SET status = ? WHERE id = ? AND child_id = ?',
    args: [status, wishId, childId],
  });
  return Number(res.rowsAffected ?? 0);
}

/* ------------------------------ 节假日豁免 ------------------------------ */

/** 全部豁免日（day 升序）。 */
export async function getHolidayExemptions(): Promise<{ day: string; note: string }[]> {
  const res = await getDb().execute({
    sql: 'SELECT day, note, created_at FROM holiday_exemptions ORDER BY day ASC',
    args: [],
  });
  return res.rows.map((r) => ({
    day: String(r.day),
    note: r.note == null ? '' : String(r.note),
  }));
}

/** 添加/更新豁免日（已存在则只更新备注）。 */
export async function upsertHolidayExemption(day: string, note: string): Promise<void> {
  await getDb().execute({
    sql: `INSERT INTO holiday_exemptions (day, note) VALUES (?, ?)
          ON CONFLICT(day) DO UPDATE SET note = excluded.note`,
    args: [day, note],
  });
}

/** 移除豁免日。 */
export async function deleteHolidayExemption(day: string): Promise<void> {
  await getDb().execute({ sql: 'DELETE FROM holiday_exemptions WHERE day = ?', args: [day] });
}

/* ------------------------------ 组队挑战 ------------------------------ */

/** 该家庭今天是否已发过挑战（created_by 收敛：表是全局的，多家庭共库）。 */
export async function hasCoopChallenge(day: string, createdBy: number): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'SELECT 1 FROM coop_challenges WHERE day = ? AND created_by = ?',
    args: [day, createdBy],
  });
  return res.rows.length > 0;
}

/** 发起今日挑战（一天一条，由路由先查重）。 */
export async function createCoopChallenge(
  day: string,
  moduleKey: string,
  moduleLabel: string,
  createdBy: number
): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO coop_challenges (day, module_key, module_label, created_by) VALUES (?, ?, ?, ?)',
    args: [day, moduleKey, moduleLabel, createdBy],
  });
}

/* --------------------------------- 事务 --------------------------------- */

/** 事务收尾口径：commit=true → COMMIT，false → ROLLBACK。 */
export interface FamilyTxOutcome<T> {
  commit: boolean;
  value: T;
}

/** 在「写锁 + BEGIN IMMEDIATE … COMMIT/ROLLBACK」边界内执行一组家庭写操作。 */
export async function runFamilyTransaction<T>(fn: () => Promise<FamilyTxOutcome<T>>): Promise<T> {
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
