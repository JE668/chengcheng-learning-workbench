// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHILD_TABLES_SRC,
  evaluateSnapshot,
  MIGRATIONS_SRC,
  parseChildTables,
  parseMigrationVersions,
} from './db-health.mjs';

const green = {
  integrity: 'ok',
  fkViolations: 0,
  tables: ['users', 'wishes', 'schema_migrations'],
  childIdTables: ['wishes'],
  childTables: ['wishes'],
  migrations: [
    { version: 1, status: 'applied' },
    { version: 2, status: 'applied' },
  ],
  sourceVersions: [1, 2],
  orphans: [{ table: 'wishes', count: 0 }],
  walBytes: 0,
};

describe('数据库巡检', () => {
  it('从源码解析出 CHILD_TABLES 清单', () => {
    const source =
      "const x = 1;\nexport const CHILD_TABLES = [\n  'a_table',\n  'b_table',\n] as const;";
    expect(parseChildTables(source)).toEqual(['a_table', 'b_table']);
    // 真实源码里的清单也要能读出来，而且不含表头注释里的词
    const real = parseChildTables(readFileSync(CHILD_TABLES_SRC, 'utf8'));
    expect(real.length).toBeGreaterThan(20);
    expect(real).toContain('wishes');
    expect(real.every((t) => /^[a-z0-9_]+$/.test(t))).toBe(true);
  });

  it('从源码解析出迁移版本，且保持源码顺序（乱序时如实反映）', () => {
    const source =
      "export const MIGRATIONS: Migration[] = [\n  { version: 1, name: 'a' },\n  { version: 3, name: 'b' },\n  { version: 2, name: 'c' },\n];\n\nexport const other = 1;";
    expect(parseMigrationVersions(source)).toEqual([1, 3, 2]);
    expect(parseMigrationVersions(readFileSync(MIGRATIONS_SRC, 'utf8')).length).toBeGreaterThan(20);
  });

  it('健康的快照没有任何失败项', () => {
    const { ok, warns, fails } = evaluateSnapshot(green);
    expect(fails).toEqual([]);
    expect(warns).toEqual([]);
    expect(ok.length).toBeGreaterThan(5);
  });

  it('含 child_id 但未登记的表会被抓出来', () => {
    const { fails } = evaluateSnapshot({ ...green, childIdTables: ['wishes', 'probe_secret'] });
    expect(fails.join('\n')).toContain('未登记进 CHILD_TABLES');
    expect(fails.join('\n')).toContain('probe_secret');
  });

  it('非 applied 的迁移行与重复版本都会被判失败', () => {
    const failed = evaluateSnapshot({
      ...green,
      migrations: [
        { version: 1, status: 'applied' },
        { version: 2, status: 'failed' },
      ],
    });
    expect(failed.fails.join('\n')).toContain('v2=failed');

    const duped = evaluateSnapshot({
      ...green,
      migrations: [
        { version: 2, status: 'applied' },
        { version: 2, status: 'applied' },
      ],
      sourceVersions: [2],
      childTables: ['wishes'],
    });
    expect(duped.fails.join('\n')).toContain('迁移版本重复');
  });

  it('孤儿行判失败，未应用的迁移只算警告', () => {
    const { fails, warns } = evaluateSnapshot({
      ...green,
      orphans: [{ table: 'wishes', count: 3 }],
      sourceVersions: [1, 2, 3],
    });
    expect(fails.join('\n')).toContain('wishes(3)');
    expect(warns.join('\n')).toContain('v3');
    expect(fails.join('\n')).not.toContain('v3');
  });

  it('integrity 不过与 WAL 过大分别判失败与警告', () => {
    const { fails, warns } = evaluateSnapshot({
      ...green,
      integrity: 'database disk image is malformed',
      walBytes: 100 * 1024 * 1024,
    });
    expect(fails.join('\n')).toContain('malformed');
    expect(warns.join('\n')).toContain('WAL');
  });

  it('CHILD_TABLES 里登记了不存在的表也判失败', () => {
    const { fails } = evaluateSnapshot({ ...green, childTables: ['wishes', 'ghost_table'] });
    expect(fails.join('\n')).toContain('ghost_table');
  });
});
