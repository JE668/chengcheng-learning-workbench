// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 架构护栏：服务端代码不直接调用 console.*，一律走 src/lib/server-log.ts。
 *
 * 此前 13 个服务端文件（API 路由、push-notifications、serve-media、root layout）各自
 * console.error 自由文本，没有 level 也没有稳定事件名；2026-12-17 统一收敛为一行 JSON。
 * 浏览器端（组件、error boundary、ga-hook、browser-platform）与客户端 logger 不在此列。
 */
const CONSOLE_RE = /\bconsole\.(log|error|warn|info|debug|trace)\(/;
const LIB_CLIENT_FILES = new Set([
  'logger.ts',
  'server-log.ts',
  'ga-hook.ts',
  'ga-pulse.ts',
  'tts/runtime/browser-platform.ts',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

function offendersIn(dir: string, allow: (rel: string) => boolean): string[] {
  return walk(dir)
    .filter((file) => !allow(file.slice(dir.length + 1)))
    .filter((file) => CONSOLE_RE.test(readFileSync(file, 'utf8')))
    .map((file) => file.slice(process.cwd().length + 1));
}

describe('服务端日志边界', () => {
  it('src/app/api 下的路由/辅助模块不直接调用 console.*', () => {
    const dir = join(process.cwd(), 'src', 'app', 'api');
    expect(offendersIn(dir, () => false)).toEqual([]);
  });

  it('src/lib 下的服务端模块不直接调用 console.*（客户端 logger / 浏览器模块豁免）', () => {
    const dir = join(process.cwd(), 'src', 'lib');
    expect(offendersIn(dir, (rel) => LIB_CLIENT_FILES.has(rel))).toEqual([]);
  });

  it('serverLog 暴露 debug/info/warn/error 四级，并导出纯格式化函数', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'lib', 'server-log.ts'), 'utf8');
    for (const level of ['debug', 'info', 'warn', 'error']) {
      expect(src).toMatch(new RegExp('  ' + level + '\\(msg: string'));
    }
    expect(src).toContain('export function formatLogLine(');
  });
});
