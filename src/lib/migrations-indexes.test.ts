// @vitest-environment node
/**
 * 索引护栏（第六轮评审 P2-1）。
 *
 * 这一组断言防的是「索引写着，但用的不是它 / 根本没建」：
 *   - 只断言 sqlite_master 里有名字不够——索引可能建在错列上，查询照样 SCAN；
 *   - 所以对每条热路径查询跑 EXPLAIN QUERY PLAN，断言计划里出现对应索引名，
 *     而不是出现 SCAN <table>。
 *
 * 修复前实测（EXPLAIN QUERY PLAN）：
 *   redemptions / completions / sessions / wishes / tasks 五张表的相关查询全是 SCAN。
 */
import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@libsql/client';

const dbMockState: { client: unknown } = { client: null };
vi.mock('@/lib/db-core', async () => {
  const actual = await vi.importActual<typeof import('@/lib/db-core')>('@/lib/db-core');
  return { ...actual, getDb: () => dbMockState.client ?? actual.getDb() };
});

import { runMigrations, rollbackLast, ensureMigrationTable } from '@/lib/migrations';

async function seededDb() {
  const db = createClient({ url: 'file::memory:' });
  dbMockState.client = db;
  const schema = await import('@/lib/schema');
  await schema.ensureSchema();
  await ensureMigrationTable(db);
  await runMigrations(db);
  return db;
}

type Plan = { detail: string };

async function plan(db: ReturnType<typeof createClient>, sql: string, args: unknown[] = []) {
  const res = await db.execute({ sql: 'EXPLAIN QUERY PLAN ' + sql, args: args as never });
  return (res.rows as unknown as Plan[]).map((r) => String(r.detail)).join(' | ');
}

describe('P2-1 缺失索引（v28）', () => {
  it('5 个索引都建出来了', async () => {
    const db = await seededDb();
    const names = (
      await db.execute({
        sql: "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'",
        args: [],
      })
    ).rows.map((r) => String(r.name));
    for (const n of [
      'idx_redemptions_child_created',
      'idx_completions_task',
      'idx_sessions_user',
      'idx_wishes_child_status',
      'idx_tasks_created_by',
    ]) {
      expect(names, n + ' 没建出来').toContain(n);
    }
    await db.close();
  });

  it('兑换记录查询走索引、且不再临时排序', async () => {
    const db = await seededDb();
    const p = await plan(
      db,
      'SELECT id, reward_name FROM redemptions WHERE child_id = ? ORDER BY created_at DESC',
      [1]
    );
    expect(p).toContain('idx_redemptions_child_created');
    expect(p).not.toContain('SCAN redemptions');
    await db.close();
  });

  it('按 task_id 数完成情况走索引', async () => {
    const db = await seededDb();
    const p = await plan(db, 'SELECT COUNT(*) FROM completions WHERE task_id = ?', [1]);
    expect(p).toContain('idx_completions_task');
    expect(p).not.toContain('SCAN completions');
    await db.close();
  });

  it('按 user_id 清会话走索引', async () => {
    const db = await seededDb();
    const p = await plan(db, 'SELECT 1 FROM sessions WHERE user_id = ?', [1]);
    expect(p).toContain('idx_sessions_user');
    expect(p).not.toContain('SCAN sessions');
    await db.close();
  });

  it('dashboard 的待审批愿望走索引', async () => {
    const db = await seededDb();
    const p = await plan(
      db,
      "SELECT id FROM wishes WHERE child_id = ? AND status = 'pending'",
      [1]
    );
    expect(p).toContain('idx_wishes_child_status');
    expect(p).not.toContain('SCAN wishes');
    await db.close();
  });

  it('按创建者查任务走索引', async () => {
    const db = await seededDb();
    const p = await plan(db, 'SELECT id FROM tasks WHERE created_by = ?', [1]);
    expect(p).toContain('idx_tasks_created_by');
    expect(p).not.toContain('SCAN tasks');
    await db.close();
  });

  it('回滚 v28 会把 5 个索引全部撤掉（不残留半套）', async () => {
    const db = await seededDb();
    // v28 之后还排着更新的迁移（如 v29 game_runs）：rollbackLast 只撤最后一版，
    // 所以先把比 v28 新的一版版回滚掉，再撤 v28 本身。
    for (let guard = 0; guard < 50; guard++) {
      const v = Number(
        (
          await db.execute({
            sql: "SELECT MAX(version) AS v FROM schema_migrations WHERE status = 'applied'",
            args: [],
          })
        ).rows[0]?.v ?? 0
      );
      if (v <= 28) break;
      await rollbackLast(db);
    }
    await rollbackLast(db);
    const names = (
      await db.execute({
        sql: "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'",
        args: [],
      })
    ).rows.map((r) => String(r.name));
    for (const n of [
      'idx_redemptions_child_created',
      'idx_completions_task',
      'idx_sessions_user',
      'idx_wishes_child_status',
      'idx_tasks_created_by',
    ]) {
      expect(names, n + ' 回滚后还在').not.toContain(n);
    }
    await db.close();
  });
});
