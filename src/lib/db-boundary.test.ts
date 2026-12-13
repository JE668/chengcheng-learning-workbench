// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 架构护栏：RSC 页面不得直查数据库。
 *
 * 2026-12 数据层收敛：8 个页面原先各自 `getDb().execute({ sql: ... })` 拼 SQL，
 * 表名/列名散落在 JSX 文件里，改 schema 时只能靠 grep 找。现在统一走
 * src/lib/repo/* 与领域模块（users/castle/daily-practice…），本测试守住这条线。
 */
const APP_DIR = join(process.cwd(), 'src', 'app');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(full);
  }
  return out;
}

const SQL_RE = /\b(getDb\(\)|\.execute\(\s*\{|\bsql:\s*['"`])/;

describe('数据层边界（RSC 不直查库）', () => {
  it('src/app 下的页面/布局里没有任何 SQL', () => {
    const offenders: string[] = [];
    for (const file of walk(APP_DIR)) {
      // API 路由本身就是数据层出口（route.ts），页面/布局才受这条约束
      if (file.includes('/api/') || file.endsWith('route.ts')) continue;
      const text = readFileSync(file, 'utf8');
      if (SQL_RE.test(text)) offenders.push(file.replace(process.cwd() + '/', ''));
    }
    expect(offenders).toEqual([]);
  });

  it('repo 层文件都真正导出函数（防止空壳）', () => {
    const repoDir = join(process.cwd(), 'src', 'lib', 'repo');
    const files = readdirSync(repoDir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) {
      expect(readFileSync(join(repoDir, f), 'utf8')).toMatch(/export (async )?function/);
    }
  });
});
