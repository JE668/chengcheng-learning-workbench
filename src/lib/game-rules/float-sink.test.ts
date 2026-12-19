import { describe, expect, it } from 'vitest';
import {
  FLOAT_LEVELS,
  LIQUIDS,
  OBJECTS,
  buildFloatRun,
  normalizeFloatLevel,
  sideOf,
} from '@/lib/game-rules/float-sink';

const water = LIQUIDS.find((l) => l.id === 'water')!;
const salt = LIQUIDS.find((l) => l.id === 'salt')!;
const egg = OBJECTS.find((o) => o.id === 'egg')!;
const foam = OBJECTS.find((o) => o.id === 'foam')!;
const iron = OBJECTS.find((o) => o.id === 'iron')!;

describe('float-sink 规则层', () => {
  it('同一个种子出同一套题，换种子通常换题', () => {
    const a = buildFloatRun(2026, 2).map((r) => r.liquid.id + r.objects.map((o) => o.id).join(''));
    const b = buildFloatRun(2026, 2).map((r) => r.liquid.id + r.objects.map((o) => o.id).join(''));
    const c = buildFloatRun(31, 2).map((r) => r.liquid.id + r.objects.map((o) => o.id).join(''));
    expect(a).toEqual(b);
    expect(a.join()).not.toBe(c.join());
  });

  it('三档各出 goal 轮、每轮 objs 个物体，且物体不重复', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = FLOAT_LEVELS[lv - 1];
      const rounds = buildFloatRun(777, lv);
      expect(rounds).toHaveLength(cfg.goal);
      for (const round of rounds) {
        expect(round.objects).toHaveLength(cfg.objs);
        expect(new Set(round.objects.map((o) => o.id)).size).toBe(cfg.objs);
      }
    }
  });

  it('判据只有一条：密度比液体小就浮', () => {
    expect(sideOf(foam, water)).toBe('float');
    expect(sideOf(iron, water)).toBe('sink');
    // 同一个鸡蛋：清水里沉，盐水里浮
    expect(sideOf(egg, water)).toBe('sink');
    expect(sideOf(egg, salt)).toBe('float');
  });

  it('每一轮至少一个浮的、一个沉的，且不留边界物体', () => {
    for (const lv of [1, 2, 3] as const) {
      for (let seed = 1; seed <= 20; seed += 1) {
        for (const round of buildFloatRun(seed, lv)) {
          const sides = round.objects.map((o) => sideOf(o, round.liquid));
          expect(sides).toContain('float');
          expect(sides).toContain('sink');
          for (const obj of round.objects) {
            expect(Math.abs(obj.density - round.liquid.density)).toBeGreaterThan(0.03);
          }
        }
      }
    }
  });

  it('档位越高液体越多：学徒只有清水', () => {
    const lv1 = new Set<string>();
    for (let seed = 1; seed <= 12; seed += 1)
      for (const r of buildFloatRun(seed, 1)) lv1.add(r.liquid.id);
    expect([...lv1]).toEqual(['water']);
    const lv3 = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1)
      for (const r of buildFloatRun(seed, 3)) lv3.add(r.liquid.id);
    expect(lv3.size).toBeGreaterThanOrEqual(3);
    expect(lv3.size).toBeLessThanOrEqual(4);
  });

  it('题面写着液体名字，液体表与物体表都完整', () => {
    for (const round of buildFloatRun(99, 3)) {
      expect(round.prompt).toContain(round.liquid.name);
    }
    expect(new Set(LIQUIDS.map((l) => l.id)).size).toBe(LIQUIDS.length);
    const ids = OBJECTS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(normalizeFloatLevel(undefined)).toBe(1);
    expect(normalizeFloatLevel(2.9)).toBe(2);
    expect(normalizeFloatLevel(99)).toBe(3);
  });
});
