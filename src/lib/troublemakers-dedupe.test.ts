// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb, ensureSchema } from '@/lib/db';
import { getCastleState } from '@/lib/castle';
import { MIGRATIONS } from '@/lib/migrations';
import { troubleMokoKeys } from '@/lib/moko';

const CID = 9301;
const V33 = MIGRATIONS.find((m) => m.version === 33)!;

function dateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function addDays(s: string, n: number): string {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return dateStr(dt);
}

/** 模拟旧版本的脏数据：每个漏卡日都给全部三种捣蛋萌可各插一行（31 天 × 3 = 93 行未解决）。 */
async function seedLegacyDuplicates(days: number) {
  const db = getDb();
  const today = dateStr();
  for (let i = days; i >= 1; i--) {
    const day = addDays(today, -i);
    for (const key of troubleMokoKeys) {
      await db.execute({
        sql: 'INSERT INTO troublemakers (child_id, moko_key, day, resolved) VALUES (?, ?, ?, 0)',
        args: [CID, key, day],
      });
    }
  }
}

async function cleanChild() {
  const db = getDb();
  await db.execute({ sql: 'DELETE FROM troublemakers WHERE child_id = ?', args: [CID] });
  await db.execute({ sql: 'DELETE FROM growth_events WHERE child_id = ?', args: [CID] });
  await db.execute({ sql: 'DELETE FROM daily_checkins WHERE child_id = ?', args: [CID] });
  await db.execute({ sql: 'DELETE FROM castle_state WHERE child_id = ?', args: [CID] });
  await db.execute({ sql: 'DELETE FROM moko_owned WHERE child_id = ?', args: [CID] });
  await db.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [CID] });
}

describe('捣蛋萌可去重：每种同时只有 1 只', () => {
  beforeAll(async () => {
    await ensureSchema();
  });

  beforeEach(async () => {
    const db = getDb();
    await cleanChild();
    await db.execute({
      sql: "INSERT INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '测试娃')",
      args: [CID, 'troubleseed' + CID],
    });
    // 今天已结算、无缺卡 → getCastleState 不会触发新的惩罚
    await db.execute({
      sql: 'INSERT INTO castle_state (child_id, sunlight, star_coins, prosperity, streak_days, last_settled_day, skin) VALUES (?, 0, 0, 20, 0, ?, ?)',
      args: [CID, dateStr(), 'default'],
    });
    // 临时去掉唯一索引，模拟迁移前的旧库（那时库里允许同一只萌可多行未解决）
    await db.execute({ sql: 'DROP INDEX IF EXISTS idx_troublemakers_one_unresolved', args: [] });
  });

  afterEach(async () => {
    await cleanChild();
    // 清理后重新跑一次 v33：恢复唯一索引（幂等，可重复执行）
    await V33.up(getDb());
  });

  it('旧库里 93 行重复未解决记录，大厅视图只展示 3 只且每种各 1 只', async () => {
    const db = getDb();
    await seedLegacyDuplicates(31);
    const raw = await db.execute({
      sql: 'SELECT COUNT(*) AS n FROM troublemakers WHERE child_id = ? AND resolved = 0',
      args: [CID],
    });
    expect(Number(raw.rows[0]?.n)).toBe(93);

    const state = await getCastleState(CID);
    expect(state.troublemakers.length).toBe(3);
    expect(state.troublemakers.map((t) => t.key)).toEqual([...troubleMokoKeys]);
    // 每只都有名字和头像，不会出现 93 个同名头像
    for (const t of state.troublemakers) {
      expect(t.name).not.toBe('捣蛋萌可');
      expect(t.img).not.toBe('');
    }
  });

  it('迁移 v33：重复行标记为已解决，只保留最近一天的每种 1 行，并建立部分唯一索引', async () => {
    const db = getDb();
    await seedLegacyDuplicates(31);
    await V33.up(db);

    const left = await db.execute({
      sql: 'SELECT moko_key, day FROM troublemakers WHERE child_id = ? AND resolved = 0 ORDER BY id',
      args: [CID],
    });
    expect(left.rows.length).toBe(3);
    expect(left.rows.map((r) => String(r.moko_key))).toEqual([...troubleMokoKeys]);
    const latestDay = addDays(dateStr(), -1);
    expect(left.rows.every((r) => String(r.day) === latestDay)).toBe(true);

    // 历史行仍保留（标记为 resolved=1），总共 93 行一条不少
    const all = await db.execute({
      sql: 'SELECT COUNT(*) AS n, SUM(resolved) AS r FROM troublemakers WHERE child_id = ?',
      args: [CID],
    });
    expect(Number(all.rows[0]?.n)).toBe(93);
    expect(Number(all.rows[0]?.r)).toBe(90);

    // 幂等：再跑一次不报错、不丢数据
    await expect(V33.up(db)).resolves.toBeUndefined();
    const again = await db.execute({
      sql: 'SELECT COUNT(*) AS n FROM troublemakers WHERE child_id = ? AND resolved = 0',
      args: [CID],
    });
    expect(Number(again.rows[0]?.n)).toBe(3);

    // 唯一索引兜底：同一只捣蛋萌可不能再插第二行未解决记录
    await expect(
      db.execute({
        sql: 'INSERT INTO troublemakers (child_id, moko_key, day, resolved) VALUES (?, ?, ?, 0)',
        args: [CID, troubleMokoKeys[0], dateStr()],
      })
    ).rejects.toThrow(/UNIQUE/i);

    const state = await getCastleState(CID);
    expect(state.troublemakers.length).toBe(3);
  });
});
