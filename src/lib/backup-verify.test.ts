// @vitest-environment node
/**
 * 备份产物验收：用**真的 sqlite 文件**跑一遍，而不是 mock。
 *
 * ## 为什么这条测试之前不存在
 * backup.ts 的自检函数此前只看两件事：integrity_check == 'ok'、表数 ≥ 10。
 * 一个「表都建了但没有/WAL 丢了一半」的产物能全绿通过，然后按 mtime
 * 挤掉上一份好备份。而它的失败后果是延迟的：cron 里没人看，直到真要恢复那天。
 *
 * ## 这里验的五类坏产物
 *   1. 缺孩子数据表 —— 恢复后孩子的成长记录缺一块，而家长账号/设置都好好的，
 *      看起来像「只是有些数据没回来」，最难被发现的那一种；
 *   2. 迁移记录里有 failed 行 —— 恢复后下一次冷启动在 ensureSchema 抛错，全站 500；
 *   3. 外键不自洽 —— 恢复后第一件事就是拿它当权威数据，孤儿行会被业务逻辑放大；
 *   4. 被截断/根本不是 sqlite 文件；
 *   5. 半截库（表数不够）。
 *
 * ## 夹具怎么来
 * 测试环境 TURSO_URL=file::memory:（见 vitest.setup.ts），所以 ensureSchema()
 * 在内存里把 36 张表 + 28 条迁移全跑一遍，再用 VACUUM INTO 落成一份**生产同构**
 * 的夹具文件；每个用例 copy 一份再破坏，互不干扰。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient } from '@libsql/client';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getDb, ensureSchema } from '@/lib/db';
import { verifyBackupFile } from './backup';

const dirs: string[] = [];
let template = '';

function tmpFile(name: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'backup-verify-'));
  dirs.push(dir);
  const file = path.join(dir, name);
  if (template) copyFileSync(template, file);
  return file;
}

beforeAll(async () => {
  await ensureSchema();
  const dir = mkdtempSync(path.join(tmpdir(), 'backup-template-'));
  dirs.push(dir);
  template = path.join(dir, 'template.db');
  await getDb().execute({ sql: `VACUUM INTO '${template}'`, args: [] });
}, 60000);

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe('备份产物验收 · verifyBackupFile', () => {
  it('真实迁移过的库应通过', async () => {
    const file = tmpFile('local.db');
    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(true);
  });

  it('缺一张孩子数据表就判失败，并点名是哪张', async () => {
    const file = tmpFile('local.db');
    const db = createClient({ url: 'file:' + file });
    await db.execute({ sql: 'DROP TABLE wishes', args: [] });
    db.close();

    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('wishes');
  });

  it('迁移记录里有 failed 行就判失败（恢复后冷启动会全站 500）', async () => {
    const file = tmpFile('local.db');
    const db = createClient({ url: 'file:' + file });
    const { rows } = await db.execute({
      sql: 'SELECT MAX(version) AS v FROM schema_migrations',
      args: [],
    });
    const v = Number(rows[0]?.v ?? 0);
    await db.execute({
      sql: "UPDATE schema_migrations SET status = 'failed' WHERE version = ?",
      args: [v],
    });
    db.close();

    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('v' + v + '=failed');
  });

  it('外键违规就判失败', async () => {
    const file = tmpFile('local.db');
    const db = createClient({ url: 'file:' + file });
    // 默认开着的 FK 约束会当场拦住这条脏数据；我们要制造的是「产物里已经有孤儿行」
    // 这种状态（历史上由半迁移/人工改库产生），所以先关约束再写。
    await db.execute({ sql: 'PRAGMA foreign_keys = OFF', args: [] });
    await db.execute({
      sql: 'CREATE TABLE fk_probe (a INTEGER REFERENCES users(id))',
      args: [],
    });
    await db.execute({ sql: 'INSERT INTO fk_probe (a) VALUES (999999)', args: [] });
    db.close();

    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('外键违规');
  });

  it('被截断的文件判失败而不是抛错', async () => {
    const file = tmpFile('local.db');
    const head = readFileSync(file).subarray(0, 512);
    writeFileSync(file, head);

    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/打不开备份文件|integrity_check/);
  });

  it('只有几张表（半截库）判失败', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'backup-verify-'));
    dirs.push(dir);
    const file = path.join(dir, 'thin.db');
    const db = createClient({ url: 'file:' + file });
    await db.execute({ sql: 'CREATE TABLE a (x INTEGER)', args: [] });
    await db.execute({ sql: 'CREATE TABLE b (x INTEGER)', args: [] });
    db.close();

    const res = await verifyBackupFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('张业务表');
  });
});
