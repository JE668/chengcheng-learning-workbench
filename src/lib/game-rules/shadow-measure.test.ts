import { describe, it, expect } from 'vitest';
import {
  MEASURE_LEVELS,
  buildMeasureRun,
  measureConfig,
  meterText,
  normalizeMeasureLevel,
} from './shadow-measure';

describe('shadow-measure 规则层', () => {
  it('同种子出同一份题', () => {
    expect(buildMeasureRun(777, 1)).toEqual(buildMeasureRun(777, 1));
    expect(buildMeasureRun(777, 1)).not.toEqual(buildMeasureRun(778, 1));
  });

  it('三档题数与卡数跟着档位走', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildMeasureRun(4242, lv);
      const cfg = MEASURE_LEVELS[lv - 1];
      expect(rounds).toHaveLength(cfg.goal);
      for (const r of rounds) expect(r.options).toHaveLength(cfg.options);
    }
  });

  it('比例成立：树高 / 树影 === 杆高 / 杆影', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const lv of [1, 2, 3] as const) {
        for (const r of buildMeasureRun(seed, lv)) {
          expect(r.treeShadow / r.answer).toBeCloseTo(r.poleShadow / r.poleHeight, 6);
          expect(r.answer).toBeGreaterThan(0);
          expect(r.treeShadow).toBeGreaterThan(0);
        }
      }
    }
  });

  it('答案在卡里且只出现一次，卡都是正数', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const r of buildMeasureRun(31, lv)) {
        expect(r.options.filter((v) => v === r.answer)).toHaveLength(1);
        expect(new Set(r.options).size).toBe(r.options.length);
        for (const v of r.options) expect(v).toBeGreaterThan(0);
      }
    }
  });

  it('题面给出三个数字，但不写答案', () => {
    const r = buildMeasureRun(9, 2)[0];
    expect(r.prompt).toContain(meterText(r.poleHeight));
    expect(r.prompt).toContain(meterText(r.poleShadow));
    expect(r.prompt).toContain(meterText(r.treeShadow));
    expect(r.prompt).toContain('大树有多高');
  });

  it('档位钳制', () => {
    expect(normalizeMeasureLevel(0)).toBe(1);
    expect(normalizeMeasureLevel(9)).toBe(3);
    expect(normalizeMeasureLevel(undefined)).toBe(1);
    expect(measureConfig(3).goal).toBe(5);
  });
});
