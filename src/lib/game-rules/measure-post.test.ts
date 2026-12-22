import { describe, it, expect } from 'vitest';
import {
  MEASURE_BASE_SCORE,
  MEASURE_ITEMS,
  MEASURE_LEVELS,
  MEASURE_PERFECT_BONUS,
  MEASURE_STREAK_BONUS,
  MEASURE_WIN_BURN_BONUS,
  buildMeasureRun,
  measureItemById,
  measureTag,
  normalizeMeasureLevel,
} from './measure-post';

describe('量词快递站 measure-post 规则层', () => {
  it('同一种子产出完全一致，不同种子会换一批包裹', () => {
    expect(buildMeasureRun(2026, 2)).toEqual(buildMeasureRun(2026, 2));
    const a = buildMeasureRun(1, 3)
      .map((r) => r.item.id)
      .join(',');
    const b = buildMeasureRun(99, 3)
      .map((r) => r.item.id)
      .join(',');
    expect(a).not.toBe(b);
  });

  it('三档：件数 = goal、不出超档的包裹、一局内不重复', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = MEASURE_LEVELS[lv - 1];
      const rounds = buildMeasureRun(777, lv);
      expect(rounds).toHaveLength(cfg.goal);
      expect(new Set(rounds.map((r) => r.item.id)).size).toBe(cfg.goal);
      for (const r of rounds) expect(r.item.lv).toBeLessThanOrEqual(lv);
    }
    // 学徒档只出 lv=1 的包裹
    const easy = MEASURE_ITEMS.filter((it) => it.lv === 1);
    for (const r of buildMeasureRun(42, 1)) expect(easy).toContain(r.item);
  });

  it('邮戳架恰好摆 cfg.tiles 枚不同量词，含唯一正确答案，干扰项都不是可替代说法', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = MEASURE_LEVELS[lv - 1];
      for (const seed of [1, 2, 3, 42, 777, 2026]) {
        for (const r of buildMeasureRun(seed, lv)) {
          expect(r.tiles).toHaveLength(cfg.tiles);
          expect(new Set(r.tiles).size).toBe(cfg.tiles);
          expect(r.tiles.filter((m) => m === r.item.mw)).toHaveLength(1);
          for (const m of r.tiles) {
            if (m === r.item.mw) continue;
            expect(r.item.avoid ?? []).not.toContain(m);
            expect(m).not.toBe(r.item.mw);
          }
          expect(r.tiles[r.tiles.indexOf(r.item.mw)]).toBe(r.item.mw);
        }
      }
    }
  });

  it('包裹说明文案含中文名词与 emoji，且不泄露量词', () => {
    for (const r of buildMeasureRun(314, 3)) {
      expect(r.orderLine).toContain(r.item.noun);
      expect(r.orderLine).not.toContain(r.item.mw);
      expect(r.item.emoji.length).toBeGreaterThan(0);
    }
  });

  it('档位钳制到 1..3，tag 取量词类别', () => {
    expect(normalizeMeasureLevel(undefined)).toBe(1);
    expect(normalizeMeasureLevel(0)).toBe(1);
    expect(normalizeMeasureLevel(-3)).toBe(1);
    expect(normalizeMeasureLevel(2)).toBe(2);
    expect(normalizeMeasureLevel(3)).toBe(3);
    expect(normalizeMeasureLevel(9)).toBe(3);
    const r = buildMeasureRun(5, 1)[0];
    expect(['动物量词', '植物量词', '自然量词', '日常量词']).toContain(measureTag(r));
    expect(measureTag(r)).toBe(r.item.cat);
  });

  it('数据自检：id 唯一、四类量词都有、每档都有新包裹、分数常量为正', () => {
    const ids = MEASURE_ITEMS.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const it of MEASURE_ITEMS) {
      expect(it.noun.length).toBeGreaterThan(0);
      expect(it.mw.length).toBeGreaterThan(0);
      expect(measureItemById(it.id)).toBe(it);
    }
    const cats = new Set(MEASURE_ITEMS.map((it) => it.cat));
    expect(cats.size).toBe(4);
    for (const lv of [1, 2, 3] as const) {
      expect(MEASURE_ITEMS.filter((it) => it.lv === lv).length).toBeGreaterThanOrEqual(20);
      expect(MEASURE_ITEMS.filter((it) => it.lv <= lv).length).toBeGreaterThanOrEqual(
        MEASURE_LEVELS[lv - 1].goal * 3
      );
    }
    expect(MEASURE_BASE_SCORE).toBeGreaterThan(0);
    expect(MEASURE_STREAK_BONUS).toBeGreaterThan(0);
    expect(MEASURE_PERFECT_BONUS).toBeGreaterThan(0);
    expect(MEASURE_WIN_BURN_BONUS).toBeGreaterThan(0);
  });
});
