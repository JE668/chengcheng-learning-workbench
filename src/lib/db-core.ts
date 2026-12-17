import { createClient, Client, Transaction, InStatement, ResultSet } from '@libsql/client';
import { AsyncLocalStorage } from 'node:async_hooks';

const url = process.env.TURSO_URL || 'file:local.db';
const authToken = process.env.TURSO_AUTH_TOKEN;

type ExecStmt = string | { sql: string; args?: unknown[]; namedArgs?: Record<string, unknown> };

let rawClient: Client | null = null;
let client: Client | null = null;

/** @libsql/client 0.18+ 的事务对象；只在 withWriteTransaction 的异步上下文里可见。 */
const activeTransaction = new AsyncLocalStorage<Transaction>();

export function getRawClient(): Client {
  if (!rawClient) {
    // 本地 file: 库：并发连接（含事务独占的连接）写锁冲突时最多等 5s 再报 SQLITE_BUSY，
    // 而不是默认的 0ms 立即失败；远程 libsql 会忽略此项。
    rawClient = createClient({ url, timeout: 5000, ...(authToken ? { authToken } : {}) });
  }
  return rawClient;
}

function normalizeStmt(stmt: ExecStmt): InStatement {
  const s = typeof stmt === 'string' ? { sql: stmt } : { ...stmt };
  if (s.args === undefined && s.namedArgs === undefined) s.args = [];
  return s as InStatement;
}

/**
 * 获取（单例）数据库客户端。
 *
 * @libsql/client 0.18 起每次 execute 都从连接池借一条连接、用完即还，事务状态
 * 不再挂在「连接级」上 —— 旧的 db.execute('BEGIN IMMEDIATE') … COMMIT 会散到不同
 * 连接上。现在写事务一律走 withWriteTransaction：事务对象存进 AsyncLocalStorage，
 * 事务回调里的 getDb().execute / batch / executeMultiple 自动路由到同一个事务连接
 * （包括只拿 getDb() 的 helper，如 castle-items.restoreDayTx）；事务外照常走连接池。
 * execute 未传 args 时仍自动补空数组，避免 libSQL 在 stmtToHrana 中对 undefined args
 * 调用 Object.entries 抛错。
 */
export function getDb(): Client {
  if (!client) {
    const target = getRawClient();
    client = new Proxy(target, {
      get(t, prop) {
        if (prop === 'execute') {
          return (stmt: ExecStmt): Promise<ResultSet> => {
            const s = normalizeStmt(stmt);
            const tx = activeTransaction.getStore();
            return tx ? tx.execute(s) : t.execute(s);
          };
        }
        if (prop === 'batch' || prop === 'executeMultiple') {
          return (...args: unknown[]): Promise<unknown> => {
            const tx = activeTransaction.getStore();
            if (tx) {
              const fn = (tx as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[
                prop
              ];
              return fn.apply(tx, args);
            }
            const fn = (t as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[
              prop
            ];
            return fn.apply(t, args);
          };
        }
        const val = Reflect.get(t, prop, t);
        if (typeof val === 'function') return val.bind(t);
        return val;
      },
    }) as unknown as Client;
  }
  return client;
}

/**
 * 进程内写互斥锁。
 *
 * 虽然 @libsql/client 0.18 的写事务会独占一条连接、数据库层面已有 BEGIN IMMEDIATE
 * 串行化，但进程内仍用一条队列把「取号 → 开启事务 → 提交」排队：避免高并发下
 * 多个事务同时抢占连接池（SQLITE_BUSY / TRANSACTION_ACTIVE），也让写操作顺序可预期。
 * 单实例部署（NAS/轻量云）足够；多实例需上 Redis 锁，本项目暂无此场景。
 */
let writeQueue: Promise<void> = Promise.resolve();

export function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn);
  // 无论成功失败都放行队列，避免一次异常卡死后续所有写操作。
  writeQueue = run.then(
    () => {},
    () => {}
  );
  return run;
}

async function runWriteTransaction<R>(
  fn: () => Promise<R>,
  shouldCommit: (result: R) => boolean
): Promise<R> {
  return withWriteLock(async () => {
    const tx = await getRawClient().transaction('write');
    try {
      const result = await activeTransaction.run(tx, fn);
      if (shouldCommit(result)) {
        await tx.commit();
      } else {
        await tx.rollback();
      }
      return result;
    } catch (e) {
      // commit 失败时驱动已在归还连接时自动 ROLLBACK；对已结算的事务 rollback 是幂等的。
      await tx.rollback().catch(() => {});
      throw e;
    } finally {
      // 幂等：commit/rollback 已归还连接时是 no-op；任何提前退出都保证连接不泄漏。
      tx.close();
    }
  });
}

/** 写锁 + 数据库写事务：fn 正常返回则 COMMIT，抛错或 commit 失败则整体 ROLLBACK。 */
export function withWriteTransaction<T>(fn: () => Promise<T>): Promise<T> {
  return runWriteTransaction(fn, () => true);
}

/**
 * 同 withWriteTransaction，但由回调显式决定提交还是回滚：
 * `{ commit: false, value }` 回滚事务后返回 value（用于「校验不通过 → 返回业务失败文案」的分支）。
 */
export function withWriteTransactionOutcome<T>(
  fn: () => Promise<{ commit: boolean; value: T }>
): Promise<T> {
  return runWriteTransaction(fn, (outcome) => outcome.commit).then((outcome) => outcome.value);
}
