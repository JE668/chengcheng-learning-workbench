#!/usr/bin/env node
/**
 * 从 tailwind.config.ts 的 colors.moko 生成两份产物：
 *
 *   1. src/app/moko-vars.generated.css —— CSS 自定义属性（--moko-*、--moko-*-soft）
 *      以及品牌语义别名（--color-brand-* 全部指向 moko token）
 *   2. src/lib/moko-palette.generated.ts —— 给组件用的调色板常量
 *
 * 为什么要有这个生成步骤：色板曾经同时存在于四处（tailwind.config.ts、
 * src/lib/design-tokens.ts、src/app/globals.css 的 :root、以及组件里的硬编码 hex），
 * 改一次色要改四处，忘一处就是「页面某一小块颜色不对」这种没人报的 bug。
 * 现在事实来源只有 tailwind.config.ts 一处，其余全部生成，CI 会校验生成物与源一致。
 *
 * 用法：node scripts/gen-design-vars.mjs（改完 tailwind.config.ts 的 moko 色板后跑一次）
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BRAND_ALIASES, ROOT, readMokoColors, soften } from './moko-tokens.mjs';

const CSS_OUT = join(ROOT, 'src', 'app', 'moko-vars.generated.css');
const TS_OUT = join(ROOT, 'src', 'lib', 'moko-palette.generated.ts');
const QUOTE = String.fromCharCode(39);

export function buildCss(palette) {
  const names = Object.keys(palette);
  const lines = [
    '/* ⚠️ 自动生成，请勿手改 —— node scripts/gen-design-vars.mjs',
    ' * 来源：tailwind.config.ts 的 theme.extend.colors.moko',
    ' * 用途：① --moko-* 供 CSS/内联样式使用；② --moko-*-soft 是浅一档（与白色混 40%）；',
    ' *       ③ --color-brand-* 是语义别名，全部指向 moko token，不再各自硬编码。',
    ' */',
    ':root {',
  ];
  for (const name of names) lines.push('  --moko-' + name + ': ' + palette[name] + ';');
  for (const name of names) {
    lines.push('  --moko-' + name + '-soft: ' + soften(palette[name]) + ';');
  }
  lines.push('');
  for (const [brand, mokoName] of Object.entries(BRAND_ALIASES)) {
    if (!(mokoName in palette)) {
      throw new Error('品牌别名 ' + brand + ' 指向不存在的 moko 色：' + mokoName);
    }
    lines.push('  --color-brand-' + brand + ': var(--moko-' + mokoName + ');');
  }
  lines.push('}', '');
  return lines.join('\n');
}

export function buildTs(palette) {
  const names = Object.keys(palette);
  const lines = [
    '/**',
    ' * ⚠️ 自动生成，请勿手改 —— node scripts/gen-design-vars.mjs',
    ' * 来源：tailwind.config.ts 的 theme.extend.colors.moko',
    ' *',
    ' * 组件里需要真实色值（SVG fill、canvas、内联渐变）时用这里，',
    ' * 不要再写字面量 hex —— 改了配置却漏改组件，是「颜色悄悄不对」最常见的来源。',
    ' */',
    '',
    'export const MOKO_PALETTE = {',
  ];
  for (const name of names) {
    lines.push('  ' + name + ': ' + QUOTE + palette[name] + QUOTE + ',');
  }
  lines.push('} as const;', '');
  lines.push('/** 浅一档（与白色混 40%），用于渐变起点、暗色模式品牌色。 */');
  lines.push('export const MOKO_SOFT = {');
  for (const name of names) {
    lines.push('  ' + name + ': ' + QUOTE + soften(palette[name]) + QUOTE + ',');
  }
  lines.push('} as const;', '');
  lines.push('export type MokoColorName = keyof typeof MOKO_PALETTE;', '');
  lines.push('/** 品牌语义名 → moko 名（与 CSS 里的 --color-brand-* 同源同序）。 */');
  lines.push('export const BRAND_TO_MOKO = {');
  for (const [brand, mokoName] of Object.entries(BRAND_ALIASES)) {
    lines.push('  ' + brand + ': ' + QUOTE + mokoName + QUOTE + ',');
  }
  lines.push('} as const;', '');
  return lines.join('\n');
}

function main() {
  const palette = readMokoColors();
  writeFileSync(CSS_OUT, buildCss(palette), 'utf8');
  writeFileSync(TS_OUT, buildTs(palette), 'utf8');
  console.log('✅ 生成 ' + Object.keys(palette).length + ' 个 moko 色');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
