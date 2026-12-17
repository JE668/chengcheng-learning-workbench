// @vitest-environment node
/**
 * db-core 事务原语回归（@libsql/client 0.18 迁移）。
 *
 * 0.18 起每次 execute 各自从连接池借还连接，手写 BEGIN/COMMIT 已失效；
 * 这里锁死 withWriteTransaction / withWriteTransactionOutcome 的语义：
 *   - 正常返回 → COMMIT；回调抛错 → 整体 ROLLBACK 且连接归还（后续事务仍可用）；
 *   - 事务回调里所有 getDb().execute / batch（含事务外预先取得的 getDb() 引用、helper 调用）
 *     都自动路由到同一个事务连接；
 *   - outcome { commit: false } → ROLLBACK 并把 value 返回给调用方。
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, withWriteTransaction, withWriteTransactionOutcome } from '@/lib/db';

async function insert(id: number, v: string) {
  return getDb().execute({ sql: 'INSERT INTO tx_probe (id, v) VALUES (?, ?)', args: [id, v] });
}

async function probeValues(): Promise<string[]> {
  const res = await getDb().execute('SELECT v FROM tx_probe ORDER BY id');
  return res.rows.map((r) => String(r.v));
}

describe('db-core 写事务（libsql 0.18）', () => {
  beforeEach(async () => {
    const db = getDb();
    await db.execute(
      'CREATE TABLE IF NOT EXISTS tx_probe (id INTEGER PRIMARY KEY, v TEXT NOT NULL)'
    );
    await db.execute('DELETE FROM tx_probe');
  });

  it('withWriteTransaction：回调正常返回即提交，事务后数据可见', async () => {
    const ret = await withWriteTransaction(async () => {
      await insert(1, 'a');
      await insert(2, 'b');
      return 'ok';
    });
    expect(ret).toBe('ok');
    expect(await probeValues()).toEqual(['a', 'b']);
  });

  it('withWriteTransaction：回调抛错整体回滚（含 batch），连接归还后下一个事务仍可用', async () => {
    await insert(1, 'base');
    await expect(
      withWriteTransaction(async () => {
        const db = getDb();
        await insert(2, 'gone');
        await db.batch([
          { sql: 'INSERT INTO tx_probe (id, v) VALUES (?, ?)', args: [3, 'b1'] },
          { sql: 'INSERT INTO tx_probe (id, v) VALUES (?, ?)', args: [4, 'b2'] },
        ]);
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    expect(await probeValues()).toEqual(['base']);
    // 单连接内存库：上一笔事务没归还连接的话这里会 TRANSACTION_ACTIVE / 卡住
    await withWriteTransaction(async () => {
      await insert(5, 'after');
    });
    expect(await probeValues()).toEqual(['base', 'after']);
  });

  it('事务外预先拿到的 getDb() 引用 + helper 里的 getDb() 也路由到当前事务', async () => {
    const dbBefore = getDb();
    const helper = async () => {
      await getDb().execute({
        sql: 'INSERT INTO tx_probe (id, v) VALUES (?, ?)',
        args: [2, 'helper'],
      });
    };
    await expect(
      withWriteTransaction(async () => {
        await dbBefore.execute({
          sql: 'INSERT INTO tx_probe (id, v) VALUES (?, ?)',
          args: [1, 'outer'],
        });
        await helper();
        const mid = await dbBefore.execute('SELECT COUNT(*) AS n FROM tx_probe');
        expect(Number(mid.rows[0].n)).toBe(2);
        throw new Error('rollback-all');
      })
    ).rejects.toThrow('rollback-all');
    expect(await probeValues()).toEqual([]);
  });

  it('withWriteTransactionOutcome：commit:false 回滚并返回 value', async () => {
    const value = await withWriteTransactionOutcome(async () => {
      await insert(1, 'rolled-back');
      return { commit: false, value: '回滚文案' };
    });
    expect(value).toBe('回滚文案');
    expect(await probeValues()).toEqual([]);
  });

  it('withWriteTransactionOutcome：commit:true 提交并返回 value', async () => {
    const value = await withWriteTransactionOutcome(async () => {
      await insert(1, 'committed');
      return { commit: true, value: 42 };
    });
    expect(value).toBe(42);
    expect(await probeValues()).toEqual(['committed']);
  });
});
