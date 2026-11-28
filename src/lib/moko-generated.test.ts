import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildCss, buildTs } from '../../scripts/gen-design-vars.mjs';
import { BRAND_ALIASES, ROOT, readMokoColors, soften } from '../../scripts/moko-tokens.mjs';

/**
 * 色板单源的一致性护栏。
 *
 * 背景：色板曾经散落在 tailwind.config.ts / design-tokens.ts / globals.css / 组件 hex 四处，
 * 改一处漏三处是「某块颜色悄悄不对」的固定来源。现在其余三处都是生成的，
 * 这些用例保证「生成物与配置一致」——不跑生成器就手改生成文件的，会在这里红。
 */
describe('色板生成物与 tailwind 配置一致', () => {
  it('moko-vars.generated.css 与 colors.moko 同步', () => {
    const expected = buildCss(readMokoColors());
    const actual = readFileSync(join(ROOT, 'src/app/moko-vars.generated.css'), 'utf8');
    expect(actual).toBe(expected);
  });

  it('moko-palette.generated.ts 与 colors.moko 同步', () => {
    const expected = buildTs(readMokoColors());
    const actual = readFileSync(join(ROOT, 'src/lib/moko-palette.generated.ts'), 'utf8');
    expect(actual).toBe(expected);
  });

  it('品牌语义别名都指向存在的 moko 色，并写进 CSS 变量', () => {
    const palette = readMokoColors() as Record<string, string>;
    const css = buildCss(palette);
    for (const [brand, mokoName] of Object.entries(BRAND_ALIASES)) {
      expect(palette[mokoName]).toBeTruthy();
      expect(css).toContain('--color-brand-' + brand + ': var(--moko-' + mokoName + ');');
    }
  });

  it('soft 变体比原色更浅（三通道之和更大）', () => {
    const palette = readMokoColors();
    const sum = (value: string) =>
      [1, 3, 5].reduce((acc, i) => acc + Number.parseInt(value.slice(i, i + 2), 16), 0);
    for (const hex of Object.values(palette)) {
      expect(sum(soften(hex))).toBeGreaterThanOrEqual(sum(hex));
    }
  });
});
