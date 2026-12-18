// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 架构护栏：RSC 页面与 API 路由都不得直查数据库。
 *
 * 2026-12 数据层收敛第一轮：8 个页面原先各自 `getDb().execute({ sql: ... })` 拼 SQL，
 * 表名/列名散落在 JSX 文件里，改 schema 时只能靠 grep 找 → 收敛进 src/lib/repo/*。
 * 第二轮把 59 个 API 路由里的 SQL 也搬走（tasks/story/castle/practice/family/infra 六个
 * 模块按表归属）。同一张表的 ON CONFLICT 目标、事务边界此前各路由各写一遍，
 * push_subscriptions 的 `ON CONFLICT(endpoint)` 与真实唯一约束不匹配就是这样漏掉的。
 * 现在路由只剩鉴权、参数校验、文案与响应整形，本测试守住这条线。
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
  /** 扫描 src/app，返回直接写 SQL 的文件（相对路径）。 */
  function findOffenders(skipApi: boolean): string[] {
    const offenders: string[] = [];
    for (const file of walk(APP_DIR)) {
      if (skipApi && (file.includes('/api/') || file.endsWith('route.ts'))) continue;
      const text = readFileSync(file, 'utf8');
      if (SQL_RE.test(text)) offenders.push(file.replace(process.cwd() + '/', ''));
    }
    return offenders;
  }

  it('src/app 下的页面/布局里没有任何 SQL', () => {
    expect(findOffenders(true)).toEqual([]);
  });

  it('src/app/api 下的路由里没有任何 SQL（只做鉴权/校验/整形）', () => {
    expect(findOffenders(false)).toEqual([]);
  });

  it('repo 层文件都真正导出函数（防止空壳）', () => {
    const repoDir = join(process.cwd(), 'src', 'lib', 'repo');
    // 排除 *.test.ts：同一目录下的仓储层单测本身不导出函数，
    // 它们是「使用方」而不是「空壳」，不该被这条护栏扫到。
    const files = readdirSync(repoDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    // 六个域模块：tasks / story / castle / practice / family / infra
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const f of files) {
      expect(readFileSync(join(repoDir, f), 'utf8')).toMatch(/export (async )?function/);
    }
  });
});
