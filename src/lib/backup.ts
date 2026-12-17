import { getDb, withWriteLock } from './db';
import { CHILD_TABLES } from './child-tables';
import { createClient } from '@libsql/client';
import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * 数据库定时备份（热备）。
 *
 * 适用场景：自托管 NAS（文件型 SQLite local.db）。
 * - 首选 `VACUUM INTO`：WAL 模式下安全，在线生成一份干净一致的副本，不阻塞读写；
 * - 失败则降级：`PRAGMA wal_checkpoint(TRUNCATE)` 把 WAL 折回主库后再整文件拷贝；
 * - 保留最近 N 份（BACKUP_KEEP_COUNT，默认 14），超出自动清理。
 *
 * 注意：仅支持本地文件库（TURSO_URL=file:...）。云端 Turso（libsql://...）无法
 * 把备份写到本地磁盘，直接返回不可备份。
 */

const FILE_PREFIX = 'file:';
function dbPath(): string | null {
  // 默认值必须与 db-core.ts 的 `process.env.TURSO_URL || 'file:local.db'` 一致。
  // 否则本地（非 Docker）不设该变量时这里拿到空串 → 永远判定「仅支持本地文件库」
  // → 备份静默永不执行（Docker 里 Dockerfile 设了该 ENV，所以线上没暴露）。
  const url = process.env.TURSO_URL || 'file:local.db';
  if (!url.startsWith(FILE_PREFIX)) return null;
  return url.slice(FILE_PREFIX.length);
}

const DB_FILE = dbPath();
const BACKUP_DIR = DB_FILE ? path.join(path.dirname(DB_FILE), 'backups') : '/data/backups';
const DEFAULT_KEEP_COUNT = 14;
/**
 * 保留份数：BACKUP_KEEP_COUNT，默认 14，下限 1。
 *
 * 不能写成 `Math.max(1, Number(process.env.BACKUP_KEEP_COUNT ?? 14))`：
 * 配置写成 'abc' / 空串时 Number → NaN，而 **Math.max(1, NaN) 仍是 NaN**；
 * 更糟的是 pruneBackups 里的 `statted.slice(KEEP_COUNT)`，
 * Array.prototype.slice(NaN) 等价 slice(0) —— 返回**整个数组**，
 * 于是所有历史备份都被判成「超出保留份数」，一次备份就全删光。
 * （docker run 漏带 -e BACKUP_KEEP_COUNT 或传了空值就会触发，且不影响
 *  backupDatabase 返回 ok:true，属于「备份成功、把备份删了」的双重静默。）
 * 因此这里显式把「非有限数」退回默认值，而不是让 NaN 流进 slice()。
 */
const KEEP_COUNT = (() => {
  const raw = process.env.BACKUP_KEEP_COUNT;
  if (raw === undefined || raw.trim() === '') return DEFAULT_KEEP_COUNT;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_KEEP_COUNT;
  return Math.max(1, Math.floor(n));
})();

export interface BackupFile {
  name: string;
  size: number;
  mtime: string;
}
export interface BackupResult {
  ok: boolean;
  file?: string;
  method?: string;
  backups?: BackupFile[];
  error?: string;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * 备份至少要包含这么多张业务表，否则判定产物无效。
 * 现有 schema 是 36 张表；留足余量取 10 —— 目的是拦住「integrity_check 说 ok、
 * 但其实是个空库/半截库」这种更隐蔽的坏备份。
 */
const MIN_TABLES = 10;

/**
 * 备份产物自检：单独打开这份文件，跑 integrity_check + 数表。
 *
 * 为什么必须校验产物而不是「stat.size > 0 就算成功」：
 * - 一份被截断/半写入的 .db 文件大小 > 0，integrity_check 才会告诉你它坏了；
 * - pruneBackups 按 mtime 保留最近 N 份，一份"看起来成功"的坏备份会**挤掉上一份好备份**；
 * - 备份跑在 cron 里，没有人会点开看，直到某天真要恢复才发现 14 份全是坏的。
 *
 * 注意这里另开一个连接读产物文件：不能用主连接（它连的是源库，不是产物），
 * 也不能在同一个连接上 ATTACH（WAL 下会与正在进行的写相互影响）。
 */
export async function verifyBackupFile(
  file: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  let client: ReturnType<typeof createClient> | null = null;
  try {
    client = createClient({ url: 'file:' + file });

    const integrity = await client.execute('PRAGMA integrity_check');
    const first = integrity.rows[0];
    const verdict = first ? String(first[0] ?? '') : '';
    if (verdict !== 'ok') {
      return { ok: false, error: 'integrity_check 返回 ' + (verdict || '(空)') };
    }

    // 「表数够」只是第一道粗筛：一个只留了 10 张空表的产物同样能过。
    // 真正要问的是「这份产物恢复到机器上，孩子的东西还在不在、开机会不会炸」。
    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    );
    const names = new Set(tables.rows.map((r) => String(r[0] ?? '')));
    if (names.size < MIN_TABLES) {
      return {
        ok: false,
        error: '产物里只有 ' + names.size + ' 张业务表（至少应有 ' + MIN_TABLES + ' 张）',
      };
    }

    // ① 含 child_id 的表必须一张不少 —— 少了就是「恢复了，但孩子的成长记录缺一块」，
    //    而 parents 那边的账号/设置全都好好的，看起来像「只是有一些数据没回来」。
    const missingChildTables = CHILD_TABLES.filter((t) => !names.has(t));
    if (missingChildTables.length > 0) {
      return {
        ok: false,
        error: '产物缺少孩子数据表：' + missingChildTables.join('、'),
      };
    }

    // ② 外键必须自洽 —— 备份产物不会因为「源库活着」而被豁免，
    //    恢复后第一件事就是拿它当权威数据。
    const fk = await client.execute('PRAGMA foreign_key_check');
    if (fk.rows.length > 0) {
      return { ok: false, error: '产物外键违规 ' + fk.rows.length + ' 条' };
    }

    // ③ 迁移记录里不能有 failed 行：这样的库恢复到机器上，下一次冷启动
    //    会在 ensureSchema 里抛错，全站 500（就是 2026-10 那次事故的形态）。
    if (names.has('schema_migrations')) {
      const bad = await client.execute(
        "SELECT version, status FROM schema_migrations WHERE status <> 'applied' ORDER BY version"
      );
      if (bad.rows.length > 0) {
        return {
          ok: false,
          error:
            '产物迁移记录里有非 applied 行：' +
            bad.rows.map((r) => 'v' + String(r[0]) + '=' + String(r[1])).join('、'),
        };
      }
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, error: '打不开备份文件：' + msg(e) };
  } finally {
    client?.close();
  }
}

/** 备份一次数据库到 BACKUP_DIR/local-<时间戳>.db。 */
export async function backupDatabase(): Promise<BackupResult> {
  if (!DB_FILE) {
    return {
      ok: false,
      error: '仅支持本地文件库（TURSO_URL=file:...）备份，云端 Turso 请用平台快照',
    };
  }
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const name = `local-${stamp()}.db`;
  const dest = path.join(BACKUP_DIR, name);

  /**
   * 整个备份过程（VACUUM INTO / checkpoint / 拷贝 / 产物自检 / 清理）都在写锁内。
   *
   * 为什么必须持锁：备份与全站写事务共用同一把进程内写锁串行化，避免
   * VACUUM INTO / wal_checkpoint 与另一个请求正处在事务 await 点上时互相干扰：
   *   VACUUM INTO          → cannot VACUUM from within a transaction
   *   wal_checkpoint(...)  → database table is locked
   * 于是备份在没有锁保护时，会以「恰好在别人写的时候跑」为条件随机失败，
   * 而 cron 只看返回值，坏的时候也没人知道。
   */
  return withWriteLock(async () => {
    const db = getDb();

    // 产物落盘后统一校验；不通过就删掉，绝不进入 pruneBackups 的候选池
    // （否则一份坏备份会按 mtime 挤掉上一份好备份）。
    const accept = async (method: string): Promise<BackupResult> => {
      const check = await verifyBackupFile(dest);
      if (!check.ok) {
        await fs.unlink(dest).catch(() => {});
        await fs.unlink(dest + '-wal').catch(() => {});
        await fs.unlink(dest + '-shm').catch(() => {});
        return { ok: false, error: '备份产物自检未通过（已删除）：' + check.error };
      }
      await pruneBackups();
      return { ok: true, file: name, method };
    };

    // 首选：VACUUM INTO（热备，WAL 模式安全）。VACUUM INTO 不接受参数绑定，路径内联，
    // 但路径完全由本函数构造（无外部输入），单引号已转义，无注入风险。
    try {
      await db.execute({ sql: `VACUUM INTO '${dest.replace(/'/g, "''")}'`, args: [] });
      const st = await fs.stat(dest).catch(() => null);
      if (!st || st.size === 0) throw new Error('VACUUM INTO 未生成文件');
      return await accept('vacuum-into');
    } catch (e1) {
      // 降级：把 WAL 折回主库后整文件拷贝（checkpoint 后 local.db 自身一致）
      try {
        await db.execute({ sql: 'PRAGMA wal_checkpoint(TRUNCATE)', args: [] });
        await fs.copyFile(DB_FILE, dest);
        // checkpoint 后 -wal 已截空，但顺带拷一份保险（恢复时与 .db 同目录即可）
        await fs.copyFile(DB_FILE + '-wal', dest + '-wal').catch(() => {});
        await fs.copyFile(DB_FILE + '-shm', dest + '-shm').catch(() => {});
        return await accept('file-copy');
      } catch (e2) {
        return { ok: false, error: `vacuum: ${msg(e1)}; copy: ${msg(e2)}` };
      }
    }
  });
}

/** 清理超出保留份数的旧备份（含同名 -wal/-shm）。 */
async function pruneBackups(): Promise<void> {
  const entries = await fs.readdir(BACKUP_DIR).catch(() => []);
  const dbs = entries.filter((n) => /^local-[\w-]+\.db$/.test(n));
  const statted = await Promise.all(
    dbs.map(async (n) => {
      const p = path.join(BACKUP_DIR, n);
      const st = await fs.stat(p).catch(() => null);
      return { n, p, t: st ? st.mtimeMs : 0 };
    })
  );
  statted.sort((a, b) => b.t - a.t);
  for (const f of statted.slice(KEEP_COUNT)) {
    await fs.unlink(f.p).catch(() => {});
    await fs.unlink(f.p + '-wal').catch(() => {});
    await fs.unlink(f.p + '-shm').catch(() => {});
  }
}

/** 列出现有备份（供 /api/cron/backup GET 查看）。 */
export async function listBackups(): Promise<BackupFile[]> {
  const entries = await fs.readdir(BACKUP_DIR).catch(() => []);
  const dbs = entries.filter((n) => /^local-[\w-]+\.db$/.test(n));
  const res: BackupFile[] = [];
  for (const n of dbs) {
    const p = path.join(BACKUP_DIR, n);
    const st = await fs.stat(p).catch(() => null);
    if (st) res.push({ name: n, size: st.size, mtime: new Date(st.mtimeMs).toISOString() });
  }
  res.sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
  return res;
}
