import { describe, it, expect } from 'vitest';
import {
  LAYER_LIQUIDS,
  LAYER_OBJECTS,
  LAYER_SLOTS,
  LIQUID_LEVELS,
  buildLiquidRun,
  liquidConfig,
  normalizeLiquidLevel,
  slotOf,
} from './liquid-layers';

describe('liquid-layers 规则层', () => {
  it('同种子出同一份题', () => {
    expect(buildLiquidRun(606, 2)).toEqual(buildLiquidRun(606, 2));
    expect(buildLiquidRun(606, 2)).not.toEqual(buildLiquidRun(607, 2));
  });

  it('三档杯数与每杯物体数跟着档位走', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildLiquidRun(606, lv);
      const cfg = LIQUID_LEVELS[lv - 1];
      expect(rounds).toHaveLength(cfg.goal);
      for (const r of rounds) expect(r.objects.length).toBe(cfg.perJar);
    }
  });

  it('每杯至少两个不同的停靠位置，且不出边界物体', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      for (const lv of [1, 2, 3] as const) {
        for (const r of buildLiquidRun(seed, lv)) {
          expect(new Set(r.objects.map((o) => slotOf(o.density))).size).toBeGreaterThanOrEqual(2);
          for (const o of r.objects) {
            for (const l of LAYER_LIQUIDS)
              expect(Math.abs(l.density - o.density)).toBeGreaterThanOrEqual(0.03);
          }
        }
      }
    }
  });

  it('四个停靠位置的判据', () => {
    expect(slotOf(0.1)).toBe('oil-surface');
    expect(slotOf(0.95)).toBe('oil-water');
    expect(slotOf(1.2)).toBe('water-honey');
    expect(slotOf(2.5)).toBe('bottom');
    expect(LAYER_SLOTS.map((s) => s.id)).toEqual([
      'oil-surface',
      'oil-water',
      'water-honey',
      'bottom',
    ]);
  });

  it('物体表本身合法：id 唯一、密度为正、三层液体齐全', () => {
    expect(new Set(LAYER_OBJECTS.map((o) => o.id)).size).toBe(LAYER_OBJECTS.length);
    for (const o of LAYER_OBJECTS) expect(o.density).toBeGreaterThan(0);
    expect(LAYER_LIQUIDS.map((l) => l.density).sort()).toEqual([0.92, 1, 1.4]);
  });

  it('题面给出三层密度，档位钳制', () => {
    const r = buildLiquidRun(606, 1)[0];
    expect(r.prompt).toContain('1.4');
    expect(r.prompt).toContain('0.92');
    expect(normalizeLiquidLevel(0)).toBe(1);
    expect(normalizeLiquidLevel(9)).toBe(3);
    expect(normalizeLiquidLevel(undefined)).toBe(1);
    expect(liquidConfig(3).perJar).toBe(5);
  });
});
