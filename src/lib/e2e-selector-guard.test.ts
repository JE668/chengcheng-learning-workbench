// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * E2E 选择器护栏：不要用设计系统样式类名定位交互元素。
 *
 * 事故（2026-12-26）：主题改造把 `clay-card` 从 AnswerOptions / 设置页卡片上移除，
 * 但 business-flows 与 parent-password 两个 E2E 仍用 `button.clay-card` /
 * `div.clay-card` 定位 → 找不到元素超时，CI 连续两轮红。
 *
 * 交互元素应使用 data-testid 或语义角色定位；样式类名属于实现细节，
 * 主题迁移、Tailwind 重排都会让它们消失。这里只拦 clay-* / felt-* 两类
 * 设计系统卡片类名，不限制普通布局类（如 .grid）。
 *
 * layout-guard.spec.ts 例外：它的职责就是遍历页面上的全部卡片检查溢出，
 * 允许直接 querySelectorAll('.felt-card, .clay-card')。
 */
const ROOT = process.cwd();
const E2E_DIR = join(ROOT, 'tests', 'e2e');
const ALLOWED = new Set(['layout-guard.spec.ts']);

const CLASS_SELECTOR_RE =
  /(?:locator|querySelector|querySelectorAll)\s*\(\s*(['"`])[^'"`]*\.(?:clay|felt)-[a-z0-9-]+/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.spec\.ts$/.test(entry)) out.push(full);
  }
  return out;
}

function findViolations(): { file: string; line: number; snippet: string }[] {
  const violations: { file: string; line: number; snippet: string }[] = [];
  for (const file of walk(E2E_DIR)) {
    if (ALLOWED.has(relative(E2E_DIR, file))) continue;
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(CLASS_SELECTOR_RE)) {
      const line = text.slice(0, match.index).split('\n').length;
      violations.push({
        file: relative(ROOT, file),
        line,
        snippet: match[0].replace(/\s+/g, ' '),
      });
    }
  }
  return violations;
}

describe('E2E 选择器护栏', () => {
  it('tests/e2e 不用 clay-* / felt-* 样式类名定位元素', () => {
    expect(walk(E2E_DIR).length, '没有扫描到任何 E2E 文件，护栏可能空转').toBeGreaterThan(0);
    const violations = findViolations();
    const detail = violations.map((v) => `${v.file}:${v.line} → ${v.snippet}`).join('\n');
    expect(
      violations,
      `以下 E2E 依赖设计系统样式类名定位，主题迁移后容易失效，请改用 data-testid 或语义角色：\n${detail}`
    ).toEqual([]);
  });
});
