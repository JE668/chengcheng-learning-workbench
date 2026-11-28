import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * moko-* 色板护栏。
 *
 * 事故：组件与导航映射里用了 moko-green(39 处) / moko-orange(14 处) /
 * moko-magic / moko-white / moko-red，而 tailwind.config.ts 的 colors.moko 里
 * 没有这 5 个键。Tailwind 对未知 token **不报错也不警告**，只是不生成规则 ——
 * 构建产物里这些类的规则数是 0，于是 bg-moko-green 不生效、渐变只剩一端，
 * 而 typecheck / lint / 1152 个用例全部通过。
 *
 * 这个测试把"用了没定义的 token"从静默变成吵闹。
 */

const ROOT = process.cwd();
const CONFIG = join(ROOT, 'tailwind.config.ts');

function definedMokoTokens(): Set<string> {
  const src = readFileSync(CONFIG, 'utf8');
  const block = src.match(/moko:\s*\{([\s\S]*?)\n\s{8}\}/);
  if (!block) throw new Error('tailwind.config.ts 里找不到 colors.moko 配置块');
  const keys = new Set<string>();
  for (const m of block[1].matchAll(/^\s*([a-zA-Z][a-zA-Z0-9]*):/gm)) keys.add(m[1]);
  return keys;
}

function usedMokoTokens(): Map<string, string[]> {
  const prefix =
    '(?:^|[^a-z-])(?:bg|text|border|from|to|via|ring|fill|stroke|shadow|outline|decoration|divide|placeholder|accent|caret|border-[trblxy])-moko-([a-z][a-z0-9]*)';
  const raw = execSync(`grep -rnoE '${prefix}' src --include='*.tsx' --include='*.ts' || true`, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const used = new Map<string, string[]>();
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^([^:]+):(\d+):(.*)$/);
    if (!m) continue;
    const [, file, lineNo, tail] = m;
    const t = tail.match(/-moko-([a-z][a-z0-9]*)$/);
    if (!t) continue;
    const at = used.get(t[1]) ?? [];
    at.push(file + ':' + lineNo);
    used.set(t[1], at);
  }
  return used;
}

describe('moko-* 色板 token', () => {
  it('代码里用到的 moko-* token 都在 tailwind.config.ts 里定义', () => {
    const defined = definedMokoTokens();
    expect(defined.size).toBeGreaterThan(5); // 配置解析本身别静默失败
    const missing: string[] = [];
    for (const [token, at] of usedMokoTokens()) {
      if (defined.has(token)) continue;
      missing.push(
        'moko-' +
          token +
          '（' +
          at.slice(0, 3).join(', ') +
          (at.length > 3 ? ` 等 ${at.length} 处` : '') +
          '）'
      );
    }
    expect(
      missing,
      '这些 moko-* token 没有定义，Tailwind 不会生成任何规则：\n' + missing.join('\n')
    ).toEqual([]);
  });

  // 第二类静默失效：两个名字指向同一个色值时，`from-a to-b` 的渐变渲染成纯色，
  // 不会有任何报错。历史上 pink=rose / violet=purple / yellow=gold / cyan=mint 四组
  // 别名一共让 117 处渐变变成死渐变，现在是同色族内各挪一档。
  it('任意两个 moko-* 名字不得指向同一个色值（否则渐变渲染成纯色）', () => {
    const src = readFileSync(CONFIG, 'utf8');
    const block = src.match(/moko:\s*\{([\s\S]*?)\n\s{8}\}/);
    if (!block) throw new Error('tailwind.config.ts 里找不到 colors.moko 配置块');
    const byValue = new Map<string, string[]>();
    for (const m of block[1].matchAll(/^\s*([a-zA-Z][a-zA-Z0-9]*):\s*'([^']+)'/gm)) {
      const [, name, value] = m;
      const at = byValue.get(value) ?? [];
      at.push(name);
      byValue.set(value, at);
    }
    const dup = [...byValue.entries()]
      .filter(([, names]) => names.length > 1)
      .map(([value, names]) => `${value} ← ${names.join(' / ')}`);
    expect(dup, '这些名字同值，from/to 组合会退化成纯色：\n' + dup.join('\n')).toEqual([]);
  });
});
