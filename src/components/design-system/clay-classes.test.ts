import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * 设计系统类名护栏。
 *
 * 事故：study/StrokePlayer.tsx 写了 `clay-btn clay-theme clay-rose`，
 * EnglishTheatre.tsx 写了 `clay-card clay-theme clay-yellow`，而 globals.css 里
 * 从来没有 .clay-rose / .clay-yellow —— 构建期零告警，运行时这两个元素就只是
 * 「没有主题色」。同类事故还有 tailwind 里的 moko-green / moko-orange（56 处引用、
 * 构建产物里规则数 0）。
 *
 * 这个测试把「类名写错」从静默变成吵闹：src 里用到的每一个 clay-* 类，
 * 都必须在 globals.css 里真的存在。
 */

const ROOT = process.cwd();
const GLOBALS_CSS = join(ROOT, 'src/app/globals.css');

/** 只是标记位、本身不带样式的类（配合其他 clay-* 使用）。 */
const MARKER_CLASSES = new Set(['clay-theme']);

function definedClayClasses(): Set<string> {
  const css = readFileSync(GLOBALS_CSS, 'utf8');
  const found = new Set<string>();
  for (const m of css.matchAll(/\.(clay-[a-z0-9-]+)/g)) found.add(m[1]);
  return found;
}

function usedClayClasses(): Map<string, string[]> {
  // 排除 --clay-h / --clay-d 这类 CSS 变量（前面是 '-'）
  const raw = execSync(
    "grep -rnoE '(^|[^-])clay-[a-z0-9-]+' src --include='*.tsx' --include='*.ts' || true",
    { cwd: ROOT, encoding: 'utf8' }
  );
  const used = new Map<string, string[]>();
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^([^:]+):(\d+):(.*)$/);
    if (!m) continue;
    const [, file, lineNo, tail] = m;
    const cls = tail.replace(/^[^-]/, '');
    if (!cls.startsWith('clay-')) continue;
    // 注释里/测试文件里提到类名不算使用
    if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
    const trimmedTail = tail.trimStart();
    if (trimmedTail.startsWith('*') || trimmedTail.startsWith('//')) continue;
    if (/gradient-$/.test(cls)) continue; // 拼接前缀，见下
    const at = used.get(cls) ?? [];
    at.push(file + ':' + lineNo);
    used.set(cls, at);
  }
  return used;
}

describe('clay-* 类名与 globals.css 一致', () => {
  it('src 里用到的 clay-* 类都在 globals.css 有定义', () => {
    const defined = definedClayClasses();
    const missing: string[] = [];
    for (const [cls, at] of usedClayClasses()) {
      if (MARKER_CLASSES.has(cls)) continue;
      if (defined.has(cls)) continue;
      missing.push(cls + '（' + at.slice(0, 3).join(', ') + '）');
    }
    expect(
      missing,
      '这些 clay-* 类名没有对应样式，元素会静默失去主题色：\n' + missing.join('\n')
    ).toEqual([]);
  });
});
