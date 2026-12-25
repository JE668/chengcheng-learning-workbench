import { describe, expect, it } from 'vitest';
import { CASTLE_SKIN_KEYS, CASTLE_SKIN_THEMES, castleSkinTheme } from './castle-skins';
import { CASTLE_SCENE_PALETTES, castleScenePalette } from './castle-scene-palettes';

const distinct = (arr: string[]) => new Set(arr).size;

describe('castle-skins 皮肤主题', () => {
  it('覆盖全部 6 套皮肤：default + 5 个商城皮肤', () => {
    expect(CASTLE_SKIN_KEYS.sort()).toEqual(
      ['default', 'skin_candy', 'skin_garden', 'skin_magic', 'skin_ocean', 'skin_star'].sort()
    );
    expect(Object.keys(CASTLE_SCENE_PALETTES).sort()).toEqual(CASTLE_SKIN_KEYS);
  });

  it('每套皮肤的大厅背景与天空背景互不相同（切换皮肤一定看得见变化）', () => {
    const themes = CASTLE_SKIN_KEYS.map((k) => CASTLE_SKIN_THEMES[k]);
    expect(distinct(themes.map((t) => t.hallImage))).toBe(themes.length);
    expect(distinct(themes.map((t) => t.skyImage))).toBe(themes.length);
  });

  it('每套皮肤都有独立的 3D 色板：墙面、主屋顶与草地色互不相同', () => {
    const palettes = CASTLE_SKIN_KEYS.map((k) => castleScenePalette(k));
    expect(distinct(palettes.map((p) => p.wall))).toBe(palettes.length);
    expect(distinct(palettes.map((p) => p.roofMain))).toBe(palettes.length);
    expect(distinct(palettes.map((p) => p.grass))).toBe(palettes.length);
    for (const key of CASTLE_SKIN_KEYS) {
      if (key !== 'default')
        expect(CASTLE_SCENE_PALETTES[key]).not.toBe(CASTLE_SCENE_PALETTES.default);
    }
  });

  it('每套皮肤都标了中文名与 emoji，供切换器/HUD 展示', () => {
    for (const key of CASTLE_SKIN_KEYS) {
      const t = CASTLE_SKIN_THEMES[key];
      expect(t.key).toBe(key);
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.emoji.length).toBeGreaterThan(0);
      expect(t.hallImage).toContain('gradient');
      expect(t.skyImage).toContain('gradient');
    }
  });

  it('未知 / 空皮肤回退到 default，不抛错', () => {
    expect(castleSkinTheme('skin_unknown')).toBe(CASTLE_SKIN_THEMES.default);
    expect(castleSkinTheme('')).toBe(CASTLE_SKIN_THEMES.default);
    expect(castleSkinTheme(null)).toBe(CASTLE_SKIN_THEMES.default);
    expect(castleSkinTheme(undefined)).toBe(CASTLE_SKIN_THEMES.default);
    expect(castleSkinTheme('skin_ocean').key).toBe('skin_ocean');
    expect(castleScenePalette('skin_unknown')).toBe(CASTLE_SCENE_PALETTES.default);
    expect(castleScenePalette(null)).toBe(CASTLE_SCENE_PALETTES.default);
    expect(castleScenePalette('skin_ocean')).toBe(CASTLE_SCENE_PALETTES.skin_ocean);
  });
});
