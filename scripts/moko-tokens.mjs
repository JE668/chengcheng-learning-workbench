/**
 * 色板单一事实来源的读取与派生。
 *
 * 事实来源 = tailwind.config.ts 里的 theme.extend.colors.moko。
 * 本文件只做两件事：把那段配置解析出来，以及从十六进制派生出「浅一档」的辅助色。
 * 生成器（scripts/gen-design-vars.mjs）和测试（src/lib/moko-tokens.test.ts）共用它，
 * 避免两处各写一份解析逻辑后逐渐走偏。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 仓库根目录。
 *
 * 直接写 fileURLToPath(import.meta.url) 在 vitest 里会炸：Vite 把 import.meta.url
 * 换成不带 file: 前缀的路径，fileURLToPath 报「The URL must be of scheme file」。
 * 所以两种形态都接。
 */
function repoRoot() {
  const url = import.meta.url;
  if (url.startsWith('file:')) return fileURLToPath(new URL('..', url));
  const normalized = new URL('..', 'file://' + url).pathname;
  return decodeURIComponent(normalized).replace(/\/$/, '');
}

export const ROOT = repoRoot();
export const TAILWIND_CONFIG = join(ROOT, 'tailwind.config.ts');

const COLOR_LINE_RE = /^\s*([a-zA-Z][a-zA-Z0-9]*):\s*'([^']+)'/;

/** 从 tailwind.config.ts 源码里解析 colors.moko 块。 */
export function parseMokoColors(source) {
  const start = source.indexOf('moko: {');
  if (start === -1) {
    throw new Error('tailwind.config.ts 里找不到 colors.moko 块');
  }
  // 从 moko: { 起找到与之配对的右花括号（配置里没有嵌套对象，直接数括号即可）
  let depth = 0;
  let end = -1;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    const char = source[index];
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end === -1) {
    throw new Error('tailwind.config.ts 的 colors.moko 块没有闭合');
  }

  const palette = {};
  for (const line of source.slice(start, end).split('\n')) {
    const match = line.match(COLOR_LINE_RE);
    if (match) palette[match[1]] = match[2];
  }
  if (Object.keys(palette).length === 0) {
    throw new Error('colors.moko 解析出 0 个颜色，配置格式可能已变');
  }
  return palette;
}

export function readMokoColors() {
  return parseMokoColors(readFileSync(TAILWIND_CONFIG, 'utf8'));
}

function parseHex(hex) {
  const normalized = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`不是 6 位十六进制颜色：${hex}`);
  }
  return [0, 2, 4].map((offset) => Number.parseInt(normalized.slice(offset, offset + 2), 16));
}

function toHex(channels) {
  return `#${channels.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
}

/** 与白色混合：amount=0.4 表示 40% 白。用于「浅一档」的辅助色。 */
export function soften(hex, amount = 0.4) {
  const channels = parseHex(hex).map((value) => value + (255 - value) * amount);
  return toHex(channels);
}

/** 与黑色混合：用于「深一档」。 */
export function darken(hex, amount = 0.2) {
  const channels = parseHex(hex).map((value) => value * (1 - amount));
  return toHex(channels);
}

/**
 * 品牌语义名 → moko 名。
 * 六个 --color-brand-* 以前各有硬编码 hex，现在统一指向 moko token，
 * 改色只需要动 tailwind.config.ts 一处。
 */
export const BRAND_ALIASES = {
  love: 'pink',
  wisdom: 'violet',
  brave: 'blue',
  joy: 'yellow',
  nature: 'cyan',
  magic: 'magic',
};
