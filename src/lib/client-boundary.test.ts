// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 客户端边界护栏：'use client' 文件导出的**函数**不能在服务端组件里「调用」，
 * 只能当组件渲染或当 props 传下去。违反时 Next 抛
 * `Attempted to call X() from the server but X is on the client`（digest 2181906939），
 * 页面永远停在 loading 骨架、浏览器侧再报 React #441 —— e2e 全红而 tsc/eslint 全绿。
 * 2026-12-14 就是这样把 /study/[subject]/[module] 下的模块页全打挂的。
 */
const CLIENT_LIB = '@/lib/study-module-components';
const SRC_DIR = join(process.cwd(), 'src');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(full);
  }
  return out;
}

describe('客户端边界（RSC 不调用客户端函数）', () => {
  it('非客户端文件不得 import 客户端模块里的查表函数', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (/\.test\.tsx?$/.test(file)) continue;
      const code = readFileSync(file, 'utf8');
      const firstLine = code.split('\n').find((l) => l.trim() !== '') ?? '';
      if (firstLine.includes('use client')) continue;
      if (code.includes(CLIENT_LIB)) offenders.push(file.replace(process.cwd() + '/', ''));
    }
    expect(offenders).toEqual([]);
  });
});
