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
/**
 * @param {{ phase?: 'preboot' | 'postboot', hasSources?: boolean }} [options]
 *   phase=preboot 表示「应用还没启动、迁移还没跑」：此时 CHILD_TABLES 里尚未建出来的表
 *   不算错（它们会随迁移建出来），只当警告。容器启动自检用这个口径。
 *   hasSources=false 表示镜像里没有 src/（standalone 产物），跳过靠源码做的两项比对。
 */
export function evaluateSnapshot(snapshot, options = {}) {
  const phase = options.phase ?? 'postboot';
  const hasSources = options.hasSources ?? true;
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
  if (sourceVersions.length === 0 && hasSources)
    warns.push('没读到源码里的 MIGRATIONS，跳过版本比对');
  else if (unknown.length === 0) ok.push('已应用的版本都能在源码里找到');
  else fails.push(`库里应用了源码中不存在的版本：${unknown.map((v) => `v${v}`).join('、')}`);

  const pending = sourceVersions.filter((v) => !appliedVersions.includes(v));
  if (pending.length === 0 && sourceVersions.length > 0) ok.push('源码里的迁移都已应用');
  else if (pending.length > 0)
    warns.push(
      `有 ${pending.length} 个迁移尚未应用（下次启动会跑）：${pending.map((v) => `v${v}`).join('、')}`
    );

  const childIdTables = snapshot.childIdTables ?? [];
  if (!hasSources) {
    ok.push(`含 child_id 的表 ${childIdTables.length} 张（镜像内无源码，跳过登记核对）`);
  } else {
    const unregistered = childIdTables.filter((t) => !childTables.includes(t));
    if (unregistered.length === 0)
      ok.push(`含 child_id 的表都已登记（${childIdTables.length} 张）`);
    else
      fails.push(
        `含 child_id 但未登记进 CHILD_TABLES（还原会漏清、备份会漏导）：${unregistered.join('、')}`
      );

    if (childTables.length > 0) {
      const ghost = childTables.filter((t) => !tables.includes(t));
      if (ghost.length === 0) ok.push('CHILD_TABLES 里每张表都真实存在');
      else if (phase === 'preboot')
        warns.push(
          `${ghost.length} 张登记表还没建出来（迁移尚未执行，启动后会补）：${ghost.join('、')}`
        );
      else fails.push(`CHILD_TABLES 登记了不存在的表：${ghost.join('、')}`);
    }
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

export async function collectSnapshot(dbPath) {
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

/**
 * 一次性巡检一个库文件：快照 + 判定。
 * 给测试与「备份产物验收」这类需要程序化结果的调用方用；
 * main() 只负责把它渲染成人看的报告。
 */
export async function inspectDatabase(dbPath, options = {}) {
  const snapshot = await collectSnapshot(dbPath);
  const hasSources = options.hasSources ?? true;
  const childTables = options.childTables ?? [];
  const sourceVersions = options.sourceVersions ?? [];
  const verdict = evaluateSnapshot(
    { ...snapshot, childTables, sourceVersions },
    { phase: options.phase ?? 'postboot', hasSources }
  );
  return { snapshot, ...verdict };
}

/** 源码存在才读：standalone 镜像里没有 src/，此时退化为「只看库本身」 */
function readSources() {
  const hasFiles = existsSync(CHILD_TABLES_SRC) && existsSync(MIGRATIONS_SRC);
  if (!hasFiles) return { hasSources: false, childTables: [], sourceVersions: [] };
  return {
    hasSources: true,
    childTables: parseChildTables(readFileSync(CHILD_TABLES_SRC, 'utf8')),
    sourceVersions: parseMigrationVersions(readFileSync(MIGRATIONS_SRC, 'utf8')),
  };
}

async function main() {
  // 逃生舱：确需带病启动（例如正在手工修复）时显式跳过。
  if (process.env.DB_HEALTH_SKIP === '1') {
    console.log('DB_HEALTH_SKIP=1，跳过数据库巡检');
    return;
  }

  // 启动自检口径：npm 里用 --preboot（或 DB_HEALTH_PHASE=preboot），
  // 此时「迁移还没跑、表还没建出来」不算错。
  const phase = process.argv.includes('--preboot')
    ? 'preboot'
    : process.env.DB_HEALTH_PHASE === 'preboot'
      ? 'preboot'
      : 'postboot';

  // 与 src/lib/db-core.ts 保持同一优先级：显式参数 > DB_PATH > TURSO_URL(file:) > local.db
  const fromTurso = (process.env.TURSO_URL ?? '').startsWith('file:')
    ? process.env.TURSO_URL.slice('file:'.length)
    : '';
  const target = resolve(
    process.argv.slice(2).find((a) => !a.startsWith('--')) ||
      process.env.DB_PATH ||
      fromTurso ||
      'local.db'
  );

  if (!existsSync(target)) {
    // 首次部署时库还不存在，迁移会在应用启动时建库建表 —— 这不是故障。
    if (phase === 'preboot') {
      console.log(`数据库巡检：${target}`);
      console.log('  ⚠️  库文件不存在（首次部署），跳过自检，交给启动时的迁移');
      return;
    }
    console.error(`❌ 数据库不存在：${target}`);
    process.exit(1);
  }

  const sources = readSources();

  let report;
  try {
    report = await inspectDatabase(target, { ...sources, phase });
  } catch (e) {
    // 连 PRAGMA 都读不出来的库（文件被截断、根本不是 sqlite）——这本身就是最严重的一档。
    const reason = e instanceof Error ? e.message : String(e);
    console.error(`❌ 打不开数据库：${target}\n   ${reason}`);
    console.error(
      phase === 'preboot'
        ? '拒绝启动：这份库已经读不出来，起飞后只会全站 500。用 backups/ 里最近一份通过自检的产物替换。'
        : '这份库已经读不出来。'
    );
    process.exit(1);
  }

  const { snapshot, ok, warns, fails } = report;

  console.log(`数据库巡检：${target}${phase === 'preboot' ? '（启动前）' : ''}`);
  console.log(`表 ${snapshot.tables.length} 张 · 迁移记录 ${snapshot.migrations.length} 条\n`);
  for (const line of ok) console.log(`  ✅ ${line}`);
  for (const line of warns) console.log(`  ⚠️  ${line}`);
  for (const line of fails) console.log(`  ❌ ${line}`);

  const summary = `\n${fails.length === 0 ? '通过' : '未通过'}：${ok.length} 通过 / ${warns.length} 警告 / ${fails.length} 失败`;
  if (fails.length > 0) {
    console.error(summary);
    if (phase === 'preboot') {
      console.error(
        '拒绝启动：这份库带着未修复的损坏（起飞后只会变成「全站 500 + 没人知道为什么」）。\n' +
          '处理方式：先 node scripts/db-health.mjs 人工看一遍，用 backups/ 里最近一份通过巡检的产物替换；\n' +
          '确需带病启动时设 DB_HEALTH_SKIP=1。'
      );
    }
    process.exit(1);
  }
  console.log(summary);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
