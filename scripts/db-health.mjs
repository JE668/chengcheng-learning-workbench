/**
 * 数据库巡检：把「构建期沉默」的思路搬到数据侧。
 *
 * ## 为什么要它
 * 2026-10 那次评估里最贵的一类 bug 都不是「报错」，而是**没人报错**：
 * 迁移版本乱序 + 失败行不可翻转，导致冷启动反复重跑并最终全站 500；
 * 含 child_id 的表漏登记，导致「还原出厂设置」静默漏清、「导出备份」静默漏导。
 * 这些都能在**打开数据库看一眼**的时候发现，但没有任何东西会主动去看。
 *
 * 这个脚本就是那个「主动去看」：连上真实数据库（NAS 上的 local.db、某次备份、
 * 或者刚跑完迁移的临时库），把结构、迁移记录、外键、孤儿数据逐条比对，
 * 有问题就以非 0 退出。
 *
 * 用法：
 *   node scripts/db-health.mjs                 # 默认 ./local.db
 *   node scripts/db-health.mjs /path/to/x.db   # 指定库（例如备份产物）
 *   DB_PATH=/data/local.db node scripts/db-health.mjs
 *
 * 只读：全程只有 SELECT 与 PRAGMA，不改一个字节。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CHILD_TABLES_SRC = resolve(ROOT, 'src/lib/child-tables.ts');
export const MIGRATIONS_SRC = resolve(ROOT, 'src/lib/migrations.ts');

/** 从 src/lib/child-tables.ts 里取出 CHILD_TABLES 的字面量清单 */
export function parseChildTables(source) {
  const start = source.indexOf('CHILD_TABLES = [');
  if (start < 0) return [];
  const end = source.indexOf('] as const', start);
  const block = source.slice(start, end < 0 ? undefined : end);
  return [...block.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
}

/** 从 src/lib/migrations.ts 里取出 MIGRATIONS 的 version 序列（保持源码顺序） */
export function parseMigrationVersions(source) {
  const start = source.indexOf('export const MIGRATIONS');
  if (start < 0) return [];
  const end = source.indexOf('\n];', start);
  const block = source.slice(start, end < 0 ? undefined : end);
  return [...block.matchAll(/version:\s*(\d+)/g)].map((m) => Number(m[1]));
}

/**
 * 纯函数：给一份快照，判断哪儿不对。
 *
 * 把判断与「怎么连数据库」分开，是为了能对合成的坏快照写单测 ——
 * 否则这份巡检查本身也会变成「只在真出事的夜里才跑过一次」的代码。
 *
 * @param {{
 *   integrity?: string,
 *   fkViolations?: number,
 *   tables?: string[],
 *   childIdTables?: string[],
 *   childTables?: string[],
 *   migrations?: Array<{ version: number, status: string }>,
 *   sourceVersions?: number[],
 *   orphans?: Array<{ table: string, count: number }>,
 *   walBytes?: number,
 * }} snapshot
 */
export function evaluateSnapshot(snapshot) {
  const ok = [];
  const warns = [];
  const fails = [];
  const tables = snapshot.tables ?? [];
  const childTables = snapshot.childTables ?? [];
  const migrations = snapshot.migrations ?? [];
  const sourceVersions = snapshot.sourceVersions ?? [];

  const integrity = snapshot.integrity ?? '';
  if (integrity === 'ok') ok.push('integrity_check 通过');
  else fails.push(`integrity_check 未通过：${integrity || '（空结果）'}`);

  const fkViolations = snapshot.fkViolations ?? 0;
  if (fkViolations === 0) ok.push('外键无违规（foreign_key_check）');
  else fails.push(`外键违规 ${fkViolations} 条：有行指向已不存在的父行`);

  const failed = migrations.filter((m) => m.status !== 'applied');
  if (failed.length === 0) ok.push(`迁移记录全部为 applied（${migrations.length} 条）`);
  else
    fails.push(
      `迁移记录里有非 applied 行：${failed.map((m) => `v${m.version}=${m.status}`).join('、')}`
    );

  const appliedVersions = migrations.map((m) => m.version);
  const dupes = appliedVersions.filter((v, i) => appliedVersions.indexOf(v) !== i);
  if (dupes.length === 0) ok.push('迁移版本无重复');
  else fails.push(`迁移版本重复：${[...new Set(dupes)].map((v) => `v${v}`).join('、')}`);

  const unknown = appliedVersions.filter(
    (v) => sourceVersions.length > 0 && !sourceVersions.includes(v)
  );
  if (sourceVersions.length === 0) warns.push('没读到源码里的 MIGRATIONS，跳过版本比对');
  else if (unknown.length === 0) ok.push('已应用的版本都能在源码里找到');
  else fails.push(`库里应用了源码中不存在的版本：${unknown.map((v) => `v${v}`).join('、')}`);

  const pending = sourceVersions.filter((v) => !appliedVersions.includes(v));
  if (pending.length === 0 && sourceVersions.length > 0) ok.push('源码里的迁移都已应用');
  else if (pending.length > 0)
    warns.push(
      `有 ${pending.length} 个迁移尚未应用（下次启动会跑）：${pending.map((v) => `v${v}`).join('、')}`
    );

  const childIdTables = snapshot.childIdTables ?? [];
  const unregistered = childIdTables.filter((t) => !childTables.includes(t));
  if (unregistered.length === 0) ok.push(`含 child_id 的表都已登记（${childIdTables.length} 张）`);
  else
    fails.push(
      `含 child_id 但未登记进 CHILD_TABLES（还原会漏清、备份会漏导）：${unregistered.join('、')}`
    );

  if (childTables.length > 0) {
    const ghost = childTables.filter((t) => !tables.includes(t));
    if (ghost.length === 0) ok.push('CHILD_TABLES 里每张表都真实存在');
    else fails.push(`CHILD_TABLES 登记了不存在的表：${ghost.join('、')}`);
  }

  const orphans = (snapshot.orphans ?? []).filter((o) => o.count > 0);
  if (orphans.length === 0) ok.push('孩子数据无孤儿行');
  else
    fails.push(
      `孤儿行：${orphans.map((o) => `${o.table}(${o.count})`).join('、')} —— child_id 指向不存在的孩子`
    );

  const walBytes = snapshot.walBytes ?? 0;
  if (walBytes > 64 * 1024 * 1024)
    warns.push(`WAL 文件 ${(walBytes / 1024 / 1024).toFixed(1)} MB，建议 checkpoint`);
  else if (walBytes > 0) ok.push(`WAL ${(walBytes / 1024 / 1024).toFixed(1)} MB`);

  return { ok, warns, fails };
}

async function readSnapshot(dbPath) {
  const db = createClient({ url: 'file:' + dbPath });
  const q = async (sql) => (await db.execute({ sql, args: [] })).rows;
  try {
    const integrityRows = await q('PRAGMA integrity_check');
    const integrity = String(integrityRows[0]?.integrity_check ?? '');
    const fkViolations = (await q('PRAGMA foreign_key_check')).length;

    const tables = (
      await q(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
    ).map((r) => String(r.name));

    const childIdTables = [];
    for (const t of tables) {
      if (t.startsWith('_')) continue;
      const cols = await q(`PRAGMA table_info("${t}")`);
      if (cols.some((c) => String(c.name) === 'child_id')) childIdTables.push(t);
    }

    let migrations = [];
    if (tables.includes('schema_migrations')) {
      migrations = (await q('SELECT version, status FROM schema_migrations ORDER BY version')).map(
        (r) => ({ version: Number(r.version), status: String(r.status) })
      );
    }

    const orphans = [];
    if (tables.includes('users')) {
      for (const t of childIdTables) {
        const rows = await q(
          `SELECT COUNT(*) AS n FROM "${t}" WHERE child_id IS NOT NULL AND child_id NOT IN (SELECT id FROM users)`
        );
        orphans.push({ table: t, count: Number(rows[0]?.n ?? 0) });
      }
    }

    const walPath = dbPath + '-wal';
    const walBytes = existsSync(walPath) ? statSync(walPath).size : 0;

    return {
      integrity,
      fkViolations,
      tables,
      childIdTables,
      migrations,
      orphans,
      walBytes,
    };
  } finally {
    db.close();
  }
}

async function main() {
  // 与 src/lib/db-core.ts 保持同一优先级：显式参数 > DB_PATH > TURSO_URL(file:) > local.db
  const fromTurso = (process.env.TURSO_URL ?? '').startsWith('file:')
    ? process.env.TURSO_URL.slice('file:'.length)
    : '';
  const target = resolve(process.argv[2] || process.env.DB_PATH || fromTurso || 'local.db');
  if (!existsSync(target)) {
    console.error(`❌ 数据库不存在：${target}`);
    process.exit(1);
  }

  const snapshot = await readSnapshot(target);
  const childTables = parseChildTables(readFileSync(CHILD_TABLES_SRC, 'utf8'));
  const sourceVersions = parseMigrationVersions(readFileSync(MIGRATIONS_SRC, 'utf8'));

  const { ok, warns, fails } = evaluateSnapshot({ ...snapshot, childTables, sourceVersions });

  console.log(`数据库巡检：${target}`);
  console.log(`表 ${snapshot.tables.length} 张 · 迁移记录 ${snapshot.migrations.length} 条\n`);
  for (const line of ok) console.log(`  ✅ ${line}`);
  for (const line of warns) console.log(`  ⚠️  ${line}`);
  for (const line of fails) console.log(`  ❌ ${line}`);

  const summary = `\n${fails.length === 0 ? '通过' : '未通过'}：${ok.length} 通过 / ${warns.length} 警告 / ${fails.length} 失败`;
  if (fails.length > 0) {
    console.error(summary);
    process.exit(1);
  }
  console.log(summary);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
