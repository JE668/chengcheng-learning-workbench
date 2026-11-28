// @vitest-environment node
/**
 * 迁移系统护栏（第六轮评审 P0-2）。
 *
 * 这一组断言对应三个**已经真实发生**的故障形态，修复前每条都会红：
 *
 * ① 版本号顺序与执行顺序脱钩
 *    MIGRATIONS 数组里 27 写在 26 前面（合入晚就往后追加），而 runMigrations 直接
 *    `for (const m of MIGRATIONS)`。两条恰好互不依赖才没炸。
 *
 * ② failed 行把 applied 顶掉，迁移永久失败且无自愈路径
 *    失败路径写 status='failed' 占住 version 主键，成功路径用
 *    `INSERT OR IGNORE ... status='applied'` —— 被主键冲突**静默丢弃**。
 *    于是 getCurrentVersion 永远停在前一版、每次冷启动重跑，而 v26 建表不可重入
 *    → ensureSchema 抛错 → 全站 500。
 *
 * ③ v26 的 up 不可重入
 *    `CREATE TABLE coop_challenges_new` 没有 IF NOT EXISTS，第二次执行必失败。
 *
 * ④ rollbackLast 没有事务
 *    down 中途失败会留下 *_rollback 残表，而版本记录已删 —— 只能手工收拾。
 */
import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@libsql/client';

const dbMockState: { client: unknown } = { client: null };
vi.mock('@/lib/db-core', async () => {
  const actual = await vi.importActual<typeof import('@/lib/db-core')>('@/lib/db-core');
  return { ...actual, getDb: () => dbMockState.client ?? actual.getDb() };
});

import { MIGRATIONS, runMigrations, rollbackLast, ensureMigrationTable } from '@/lib/migrations';

async function freshDb() {
  const db = createClient({ url: 'file::memory:' });
  dbMockState.client = db;
  const schema = await import('@/lib/schema');
  await schema.ensureSchema();
  await ensureMigrationTable(db);
  await runMigrations(db);
  return db;
}

describe('护栏 · 迁移版本顺序', () => {
  it('MIGRATIONS 必须按 version 严格递增书写', () => {
    const versions = MIGRATIONS.map((m) => m.version);
    const sorted = [...versions].sort((a, b) => a - b);
    expect(
      versions,
      '数组顺序与版本号不一致。执行顺序已改为按 version 排序，但源码顺序仍必须可读 —— ' +
        '否则下一个人会照着错误顺序推断依赖关系。'
    ).toEqual(sorted);
  });

  it('版本号不重复', () => {
    const versions = MIGRATIONS.map((m) => m.version);
    expect(new Set(versions).size).toBe(versions.length);
  });
});

describe('护栏 · 失败记录必须能被后续成功翻转', () => {
  it('status=failed 的版本重跑成功后变成 applied，error 被清空', async () => {
    const db = await freshDb();
    const maxV = Math.max(...MIGRATIONS.map((m) => m.version));
    // 模拟「上一次执行失败」：主键已被 failed 行占住
    await db.execute({
      sql: "UPDATE schema_migrations SET status = 'failed', error = 'boom' WHERE version = ?",
      args: [maxV],
    });

    await runMigrations(db);

    const row = await db.execute({
      sql: 'SELECT status, error FROM schema_migrations WHERE version = ?',
      args: [maxV],
    });
    // 修复前：INSERT OR IGNORE 被主键冲突吞掉 → status 仍是 'failed'
    expect(row.rows[0].status).toBe('applied');
    expect(row.rows[0].error).toBeNull();
  });

  it('重跑后没有残留的 failed 行', async () => {
    const db = await freshDb();
    const n = await db.execute(
      "SELECT COUNT(*) c FROM schema_migrations WHERE status <> 'applied'"
    );
    expect(Number(n.rows[0].c)).toBe(0);
  });
});

describe('护栏 · v26 建表迁移可重入', () => {
  it('对已迁移的库再次执行 v26.up 不抛错', async () => {
    const db = await freshDb();
    const v26 = MIGRATIONS.find((m) => m.version === 26)!;
    await expect(v26.up(db)).resolves.toBeUndefined();
    await expect(v26.up(db)).resolves.toBeUndefined();
    // 结构仍是 (day, created_by) 复合主键
    const idx = await db.execute("PRAGMA table_info('coop_challenges')");
    expect(idx.rows.length).toBeGreaterThan(4);
  });

  it('中间态（旧表已 DROP、_new 还没 RENAME）也能接上', async () => {
    const db = await freshDb();
    const v26 = MIGRATIONS.find((m) => m.version === 26)!;
    await db.execute({ sql: 'DROP TABLE coop_challenges', args: [] });
    await db.execute({
      sql: `CREATE TABLE coop_challenges_new (
        day TEXT NOT NULL,
        created_by INTEGER NOT NULL,
        module_key TEXT NOT NULL,
        module_label TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        rewarded INTEGER DEFAULT 0,
        PRIMARY KEY (day, created_by)
      )`,
      args: [],
    });
    await v26.up(db);
    const t = await db.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coop_challenges'"
    );
    expect(t.rows.length).toBe(1);
  });
});

describe('护栏 · 回滚必须原子', () => {
  it('down 抛错时版本记录仍在，不留半截状态', async () => {
    const db = await freshDb();
    const maxV = Math.max(...MIGRATIONS.map((m) => m.version));
    const target = MIGRATIONS.find((m) => m.version === maxV)!;
    const realDown = target.down!;
    target.down = async () => {
      throw new Error('simulated mid-down failure');
    };
    try {
      await expect(rollbackLast(db)).rejects.toThrow(/simulated mid-down failure/);
    } finally {
      target.down = realDown;
    }
    const row = await db.execute({
      sql: "SELECT status FROM schema_migrations WHERE version = ? AND status = 'applied'",
      args: [maxV],
    });
    expect(row.rows.length).toBe(1);
    // 事务已 ROLLBACK：连接还能继续用
    const ok = await db.execute({ sql: 'SELECT 1 AS ok', args: [] });
    expect(Number(ok.rows[0].ok)).toBe(1);
  });

  it('正常回滚：版本记录与结构同时消失', async () => {
    const db = await freshDb();
    const maxV = Math.max(...MIGRATIONS.map((m) => m.version));
    await rollbackLast(db);
    const row = await db.execute({
      sql: 'SELECT 1 FROM schema_migrations WHERE version = ?',
      args: [maxV],
    });
    expect(row.rows.length).toBe(0);
  });
});
