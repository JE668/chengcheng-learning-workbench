#!/usr/bin/env node
/**
 * 构建产物样式护栏：断言「源码里用到的样式类，编译后的 CSS 里真的有规则」。
 *
 * ## 为什么需要它
 * 这一层问题在项目里反复出现，而且**构建期完全沉默**：
 *   - tailwind.config.ts 里没有 moko-green / moko-orange，源码 56 处引用照样构建成功，
 *     产物里 moko-green 的规则数是 0（2026-11 评估发现，已补 token）；
 *   - 4 组色名指向同一 hex，117 处 from-X to-Y 渐变编译成纯色（已拆开）；
 *   - .clay-rose / .clay-yellow 这类手写主题类没在 globals.css 定义，clay-card 直接没颜色。
 * 上面每一条都是「写得出来、编译得过、跑起来整块失效」。源码级测试（moko-tokens.test.ts、
 * clay-classes.test.ts）能挡住大部分，但它们验证的是「配置与源码一致」，不是「产物里真有」。
 * 这个脚本读 next build 之后的 .next/static/css，直接问产物要答案。
 *
 * ## 判失败的情形
 * - .next/static/css 下没有 CSS（构建产物不完整，fail-closed）；
 * - 源码里出现、产物里没有对应规则的类（打印文件名与行号）；
 * - 用例期望的类必须出现（自检脚本自身没被架空）。
 *
 * 允许清单只用来放「确实不需要生成规则」的标记类，比如 clay-theme。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_DIR = join(ROOT, 'src');
const CSS_DIR = join(ROOT, '.next', 'static', 'css');

/** 纯标记类：写在 JSX 上但不产生样式，允许产物里没有规则。 */
export const MARKER_CLASSES = new Set(['clay-theme']);

/**
 * 采集类名：两条来源。
 *  1. Tailwind 工具类带 moko- 色板名（bg- / text- / from- / to- / ring- ...）；
 *  2. 手写主题类 clay-xxx（globals.css 里定义的 .clay-card / .clay-pink / .clay-gradient-*）。
 * 模板字符串里的 clay-${theme} 不会命中（正则要求至少一个字符），动态拼接由 clay-classes.test.ts 覆盖。
 */
const TOKEN_PREFIX =
  '(?:bg|text|border|border-t|border-b|border-l|border-r|from|to|via|ring|ring-offset|divide|outline|fill|stroke|shadow|decoration|placeholder|accent|caret)';
const CLASS_RE = new RegExp(
  `(?:^|[^\\w-])((?:${TOKEN_PREFIX}-moko-[a-z0-9]+)|(clay-[a-z][a-z0-9-]*))`,
  'g'
);

export function extractClassUsages(source) {
  const found = new Set();
  for (const match of source.matchAll(CLASS_RE)) {
    found.add(match[1]);
  }
  return found;
}

export function hasClassRule(css, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`).test(css);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      walk(full, out);
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      // 测试文件里的类名字符串是断言用的样本（比如故意列出已修掉的坏名字），不是真实样式引用
      if (/\.test\.[tj]sx?$/.test(entry.name)) continue;
      out.push(full);
    }
  }
  return out;
}

function readCss() {
  if (!existsSync(CSS_DIR)) {
    throw new Error(`构建产物缺失：${CSS_DIR}（先 pnpm build）`);
  }
  const files = readdirSync(CSS_DIR).filter((name) => name.endsWith('.css'));
  if (files.length === 0) {
    throw new Error(`${CSS_DIR} 下一个 CSS 都没有，构建产物不完整，按 fail-closed 判失败`);
  }
  return files.map((name) => readFileSync(join(CSS_DIR, name), 'utf8')).join('\n');
}

/** 纯函数：一段源码文本里哪些类名在 css 中没有规则。行号从 1 开始。 */
export function findMissingInText({ text, css, markerClasses = MARKER_CLASSES }) {
  const missing = [];
  text.split('\n').forEach((line, index) => {
    for (const className of extractClassUsages(line)) {
      if (markerClasses.has(className)) continue;
      if (!hasClassRule(css, className)) {
        missing.push({ line: index + 1, className });
      }
    }
  });
  return missing;
}

export function findMissingRules({ files, css, markerClasses = MARKER_CLASSES }) {
  const missing = [];
  for (const file of files) {
    const found = findMissingInText({ text: readFileSync(file, 'utf8'), css, markerClasses });
    for (const item of found) {
      missing.push({ file: relative(ROOT, file), line: item.line, className: item.className });
    }
  }
  return missing;
}

function main() {
  const css = readCss();
  const files = walk(SRC_DIR);
  const missing = findMissingRules({ files, css });

  if (missing.length > 0) {
    const grouped = new Map();
    for (const item of missing) {
      const key = item.className;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(`${item.file}:${item.line}`);
    }
    console.error(`❌ ${missing.length} 处类名在编译后的 CSS 里没有规则：`);
    for (const [className, where] of grouped) {
      console.error(`   .${className} —— ${where.length} 处，如 ${where.slice(0, 3).join('、')}`);
    }
    console.error(
      '   若是 Tailwind token 缺失，补 tailwind.config.ts；若是手写主题类，补 src/app/globals.css。'
    );
    process.exit(1);
  }

  console.log(`✅ 源码 ${files.length} 个文件里用到的样式类，在编译后的 CSS 里都有规则`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
