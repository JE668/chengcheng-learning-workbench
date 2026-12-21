import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 设计系统护栏：全屏遮罩只能来自 ClayOverlay。
 *
 * 事故背景（2026-12）：11 个文件各自手写 `fixed inset-0 ...`，z 值散成
 * z-50 / z-[60] / z-[70] / z-[100] / z-[9999]，遮罩浓度 40% / 50% / 92%，
 * 有的带毛玻璃有的不带；判断「谁盖住谁」只能逐个 grep，新加弹层也只能靠抄。
 * 现在统一走 src/components/design-system/ClayOverlay.tsx（tone + level + padding）。
 */
const SRC = join(process.cwd(), 'src');
const DS = join(SRC, 'components', 'design-system');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.tsx')) out.push(p);
  }
  return out;
}

describe('ClayOverlay · 遮罩层单一入口', () => {
  it('design-system 之外没有手写 fixed inset-0', () => {
    const offenders = walk(SRC)
      .filter((f) => !f.startsWith(DS))
      .filter((f) => readFileSync(f, 'utf8').includes('fixed inset-0'))
      .map((f) => relative(process.cwd(), f));
    expect(offenders).toEqual([]);
  });

  it('ClayOverlay 导出 tone/level 档位', () => {
    const text = readFileSync(join(DS, 'ClayOverlay.tsx'), 'utf8');
    for (const tone of ['dim', 'blur', 'dense', 'night', 'day', 'clear']) {
      expect(text).toContain(tone + ':');
    }
    expect(text).toContain('z-[9999]');
  });
});

describe('页面进入动画 · fixed 弹层的包含块护栏', () => {
  // 事故（2026-12-21）：.page-enter 包住全站页面，进入动画曾用 fill-mode: both，完成后
  // identity matrix 的 transform 一直留在容器上 → 成为 fixed 后代的包含块。页面一滚动，
  // ClayOverlay（如捕捉萌可的星光收服仪式）就相对整页高度居中、跑到屏幕外。
  const css = readFileSync(join(SRC, 'app', 'globals.css'), 'utf8');
  const rule = css.match(/\.page-enter\s*\{[^}]*\}/)?.[0] ?? '';

  it('.page-enter 的进入动画不使用 fill-mode（both / forwards）', () => {
    expect(rule).toContain('pageEnter');
    expect(rule).not.toMatch(/\b(both|forwards)\b/);
  });

  it('pageEnter 的终帧回到自然样式（opacity 1 / 无位移）', () => {
    const frames = css.match(/@keyframes pageEnter\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
    expect(frames).toContain('opacity: 1');
    expect(frames).toMatch(/transform:\s*(none|translateY\(0\w*\)\s*scale\(1\))/);
  });
});
