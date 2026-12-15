// @vitest-environment node
/**
 * 静态资源字面量护栏：src 里写死的 /moko/、/icons/、/audio/、/images/ 路径必须在 public/ 下真实存在。
 * 事故：PageTransition 的 MOKO_AVATARS 4 个里 3 个不存在（love.jpg / wisdom.jpg / brave.jpg），
 * 每次切页 3/4 概率飞出 404；weekly-report 推送图标写成 /icons/icon-192.png（实际在 /icon-192.png）。
 * 注：动态拼出来的路径（例如 localAudioUrl）不在此扫描范围，由 audio-url.test.ts 覆盖。
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const ASSET_RE =
  /['\"`](\/(?:moko|icons|images|audio)\/[A-Za-z0-9_%.\/-]+?\.(?:webp|png|jpg|jpeg|svg|mp3|gif))['\"`]/g;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(p);
  }
  return out;
}

describe('静态资源字面量 · 不引用不存在的文件', () => {
  it('src 下的 /moko、/icons、/images、/audio 字面量都能在 public/ 找到', () => {
    const missing: string[] = [];
    for (const file of walk(path.join(ROOT, 'src'))) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(ASSET_RE)) {
        const asset = m[1];
        if (!fs.existsSync(path.join(ROOT, 'public', decodeURIComponent(asset)))) {
          missing.push(`${path.relative(ROOT, file)} → ${asset}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
