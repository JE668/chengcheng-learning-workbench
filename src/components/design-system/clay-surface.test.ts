import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * 设计系统护栏：白字卡片必须有底色。
 *
 * 事故（2026-11-29）：萌可学堂的三张学科卡写了 `text-white`，但 ClayCard 的
 * `theme="pink|blue|gold"` 只设置阴影色变量、不产生背景色 → 白字落在奶油色页面
 * 上，几乎完全看不见。类型检查、单测、e2e 都不会报，只有人眼能发现。
 *
 * 这个测试把「白字必须有面」变成构建期错误：
 *   - 只要 <ClayCard> 标签里出现 text-white，
 *   - 就必须同时出现 bg-* / from-* / to-* / via-*（背景或渐变），
 *   - 否则报出文件与行号。
 *
 * 注意：这里只做「同标签内」的静态检查，不解析 CSS 层叠；它是防复发护栏，
 * 不是样式正确性的完整证明。
 */

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else if (entry.name.endsWith('.tsx')) out.push(p);
  }
  return out;
}

interface Violation {
  file: string;
  line: number;
  tag: string;
}

function findViolations(): Violation[] {
  const violations: Violation[] = [];
  for (const file of walk(SRC)) {
    const text = readFileSync(file, 'utf8');
    const re = /<ClayCard\b[\s\S]*?>/g;
    for (const match of text.matchAll(re)) {
      const tag = match[0];
      if (!tag.includes('text-white')) continue;
      // surface（ClayCard 的底色开关）同样算「有面」：theme 只上阴影，底色由它补
      const hasSurface = /(^|[\s"'`])(bg-|from-|to-|via-|clay-gradient-|surface)/.test(tag);
      if (hasSurface) continue;
      const line = text.slice(0, match.index).split('\n').length;
      violations.push({ file: relative(ROOT, file), line, tag: tag.replace(/\s+/g, ' ') });
    }
  }
  return violations;
}

describe('ClayCard · 白字必须有底色', () => {
  it('没有「text-white 但无 bg-/gradient」的卡片', () => {
    const violations = findViolations();
    const detail = violations.map((v) => `${v.file}:${v.line} → ${v.tag}`).join('\n');
    expect(violations, `以下卡片是白字但没有背景，会在浅色页面上看不见：\n${detail}`).toEqual([]);
  });
});
