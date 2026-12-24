import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * felt-* 类名护栏（与 clay-classes.test.ts 同思路）。
 *
 * 毛毡主题靠一堆静态类名生效：写错一个字母，页面不会报错，
 * 只是那块布变成透明底。这个测试让类名写错在构建期就吵起来。
 */

const ROOT = process.cwd();
const GLOBALS_CSS = join(ROOT, 'src/app/globals.css');
const SRC = join(ROOT, 'src');

function definedFeltClasses(): Set<string> {
  const css = readFileSync(GLOBALS_CSS, 'utf8');
  const found = new Set<string>();
  for (const m of css.matchAll(/\.(felt-[a-z0-9-]+)/g)) found.add(m[1]);
  return found;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx|ts)$/.test(entry.name)) out.push(p);
  }
  return out;
}

function usedFeltClasses(): Map<string, string> {
  const used = new Map<string, string>();
  for (const file of walk(SRC)) {
    if (/\.test\.(ts|tsx)$/.test(file)) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*')) return;
      for (const m of line.matchAll(/felt-[a-z0-9-]+/g)) {
        // 拼接前缀（如 'felt-badge-' + size）不是完整类名，跳过
        if (m[0].endsWith('-')) continue;
        if (!used.has(m[0])) used.set(m[0], file + ':' + (i + 1));
      }
    });
  }
  return used;
}

describe('felt-* 类名与 globals.css 一致', () => {
  it('src 里用到的 felt-* 类都在 globals.css 有定义', () => {
    const defined = definedFeltClasses();
    const missing: string[] = [];
    for (const [cls, at] of usedFeltClasses()) {
      if (defined.has(cls)) continue;
      missing.push(cls + '（' + at + '）');
    }
    expect(missing, '这些 felt-* 类名没有对应样式：\n' + missing.join('\n')).toEqual([]);
  });

  it('至少定义了布料色、缝线、徽章与标签这几组', () => {
    const defined = definedFeltClasses();
    for (const cls of [
      'felt-card',
      'felt-badge',
      'felt-tag',
      'felt-stitched',
      'felt-grain',
      'felt-rule',
      'felt-cream',
      'felt-sand',
    ]) {
      expect(defined.has(cls), cls + ' 未定义').toBe(true);
    }
  });
});
