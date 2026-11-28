// @vitest-environment node
/**
 * 🤝 组队挑战结算回归测试（迁移 v22）：
 * - 匹配模块完成 → 进度记录；全员完成 → 各 +5 星星币，恰好一次（rewarded 抢锁防双发）
 * - 不匹配模块 / 已结算后迟到完成 → 不触发
 * - 单娃家庭不结算（组队无意义）
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, ensureSchema } from '@/lib/db';
import { recordCoopProgress, getTodayChallengeView, COOP_REWARD_STARS } from './coop-challenge';
import { dateStr } from './date';

const PARENT = 7301;
const A = 7302;
const B = 7303;

async function seedFamily() {
  const db = getDb();
  await db.execute({
    sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
          VALUES (?, 'coop-p', '', 'parent', '家长', NULL)`,
    args: [PARENT],
  });
  for (const [id, name] of [
    [A, '大宝'],
    [B, '二宝'],
  ] as const) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
            VALUES (?, ?, '', 'child', ?, ?)`,
      args: [id, `coop-${id}`, name, PARENT],
    });
    await db.execute({
      sql: `INSERT OR REPLACE INTO castle_state (child_id, star_coins) VALUES (?, 100)`,
      args: [id],
    });
  }
  // 今日挑战：凑十法
  await db.execute({
    sql: `INSERT OR REPLACE INTO coop_challenges (day, module_key, module_label, created_by)
          VALUES (?, 'make-ten', '凑十法', ?)`,
    args: [dateStr(), PARENT],
  });
  await db.execute({ sql: 'DELETE FROM coop_challenge_progress', args: [] });
}

async function coins(childId: number) {
  const r = await getDb().execute({
    sql: 'SELECT star_coins FROM castle_state WHERE child_id = ?',
    args: [childId],
  });
  return Number(r.rows[0]?.star_coins ?? 0);
}

describe('coop challenge settlement', () => {
  beforeEach(async () => {
    await ensureSchema();
    await seedFamily();
  });

  it('不匹配的模块不记进度', async () => {
    await recordCoopProgress(A, 'poems');
    const done = await getDb().execute({
      sql: 'SELECT COUNT(*) n FROM coop_challenge_progress',
      args: [],
    });
    expect(Number(done.rows[0]?.n)).toBe(0);
  });

  it('单人完成不发奖；全员完成各 +5 且只发一次', async () => {
    await recordCoopProgress(A, 'make-ten');
    expect(await coins(A)).toBe(100); // 二宝没完成，不结算

    await recordCoopProgress(B, 'make-ten'); // 全员达成
    expect(await coins(A)).toBe(100 + COOP_REWARD_STARS);
    expect(await coins(B)).toBe(100 + COOP_REWARD_STARS);

    // 迟到的重复完成（同一人再报）不重发
    await recordCoopProgress(B, 'make-ten');
    expect(await coins(A)).toBe(100 + COOP_REWARD_STARS);
    expect(await coins(B)).toBe(100 + COOP_REWARD_STARS);
  });

  it('并发抢锁：两个完成同时到达，奖励只发一轮', async () => {
    // A 先完成（未触发），再并发 B 和（已完成的）A 一起报
    await recordCoopProgress(A, 'make-ten');
    await Promise.all([recordCoopProgress(B, 'make-ten'), recordCoopProgress(B, 'make-ten')]);
    expect(await coins(A)).toBe(100 + COOP_REWARD_STARS);
    expect(await coins(B)).toBe(100 + COOP_REWARD_STARS);
  });
});
/**
 * 视图回归（P0-3）：`getTodayChallengeView` 的 SQL 曾有两个占位符只传一个参数 ——
 * libsql 把缺的参数补 NULL，`created_by = NULL` 恒假，于是函数**永远返回 null**：
 * 孩子端看不到今日挑战、家长发起后界面一片空白。而测试只覆盖 recordCoopProgress，
 * 所以它安静地坏着。这里把视图本身钉住。
 */
describe('coop challenge view', () => {
  const OTHER_PARENT = 7401;
  const OTHER_CHILD = 7402;

  async function seedOtherFamily() {
    const db = getDb();
    await db.execute({
      sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
            VALUES (?, 'coop-other', '', 'parent', '别家家长', NULL)`,
      args: [OTHER_PARENT],
    });
    await db.execute({
      sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
            VALUES (?, 'coop-other-kid', '', 'child', '别家娃', ?)`,
      args: [OTHER_CHILD, OTHER_PARENT],
    });
    await db.execute({
      sql: `INSERT OR REPLACE INTO coop_challenges (day, module_key, module_label, created_by)
            VALUES (?, 'poems', '古诗', ?)`,
      args: [dateStr(), OTHER_PARENT],
    });
  }

  beforeEach(async () => {
    await ensureSchema();
    await seedFamily();
  });

  it('返回今日挑战与每个孩子的完成态', async () => {
    await recordCoopProgress(A, 'make-ten');
    const view = await getTodayChallengeView(PARENT);
    expect(view).not.toBeNull();
    expect(view!.moduleKey).toBe('make-ten');
    expect(view!.moduleLabel).toBe('凑十法');
    expect(view!.children.map((c) => [c.id, c.completed])).toEqual([
      [A, true],
      [B, false],
    ]);
  });

  it('别家发过同日挑战不影响本家（created_by 必须进 WHERE）', async () => {
    await seedOtherFamily();
    expect((await getTodayChallengeView(PARENT))!.moduleKey).toBe('make-ten');
    expect((await getTodayChallengeView(OTHER_PARENT))!.moduleKey).toBe('poems');
  });

  it('本家今天没发起 → null（哪怕别家发过）', async () => {
    await seedOtherFamily();
    const db = getDb();
    await db.execute({
      sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
            VALUES (7501, 'coop-p2', '', 'parent', '另一个家长', NULL)`,
      args: [],
    });
    await db.execute({
      sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
            VALUES (7502, 'coop-p2-kid', '', 'child', '另一个娃', 7501)`,
      args: [],
    });
    expect(await getTodayChallengeView(7501)).toBeNull();
  });

  it('别家孩子的完成进度不串到本家', async () => {
    await seedOtherFamily();
    await recordCoopProgress(A, 'make-ten');
    await recordCoopProgress(OTHER_CHILD, 'make-ten');
    const view = await getTodayChallengeView(PARENT);
    expect(view!.children.every((c) => c.id === A || c.id === B)).toBe(true);
    expect(view!.children.find((c) => c.id === B)!.completed).toBe(false);
  });
});
