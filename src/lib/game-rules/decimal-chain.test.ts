import { describe, expect, it } from 'vitest';
import {
  DEC_BUCKET_CAP,
  DEC_LEVELS,
  MAX_DEC_ACTIONS,
  buildDecimalRun,
  decConfig,
  decDigits,
  decNeed,
  decValue,
  formatMilli,
  normalizeDecLevel,
} from '@/lib/game-rules/decimal-chain';

const SEED = 2026;

describe('decimal-chain 规则层', () => {
  it('同一种子出同一份订单，换个种子就换一批', () => {
    const a = buildDecimalRun(SEED, 1);
    const b = buildDecimalRun(SEED, 1);
    const c = buildDecimalRun(SEED + 1, 1);
    expect(a.map((r) => r.milli)).toEqual(b.map((r) => r.milli));
    expect(a.map((r) => r.milli)).not.toEqual(c.map((r) => r.milli));
    expect(a[0].orderLine).toBe(b[0].orderLine);
  });

  it('三档单数与提醒次数', () => {
    expect(DEC_LEVELS.map((c) => c.goal)).toEqual([8, 10, 12]);
    expect(DEC_LEVELS.map((c) => c.misses)).toEqual([3, 3, 2]);
    for (const lv of [1, 2, 3] as const) {
      expect(buildDecimalRun(SEED, lv).length).toBe(decConfig(lv).goal);
    }
  });

  it('每单落在档位区间，拆位加起来正好等于订单', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = decConfig(lv);
      for (const r of buildDecimalRun(SEED, lv)) {
        expect(r.milli).toBeGreaterThanOrEqual(cfg.min);
        expect(r.milli).toBeLessThanOrEqual(cfg.max);
        expect(r.digits).toHaveLength(4);
        const sum = r.digits.reduce((acc, d, place) => acc + d * decValue(place), 0);
        expect(sum).toBe(r.milli);
        expect(r.text).toBe(formatMilli(r.milli));
        expect(r.need).toBe(decNeed(r.milli));
        expect(r.need).toBeGreaterThan(0);
      }
    }
  });

  it('学徒档只出两位小数，伙计档一定出现千分位', () => {
    const easy = buildDecimalRun(SEED, 1);
    for (const r of easy) {
      expect(r.milli % 10).toBe(0);
      expect(r.digits[0]).toBe(0);
    }
    const hard = buildDecimalRun(SEED, 2);
    expect(hard.some((r) => r.digits[0] > 0)).toBe(true);
  });

  it('局内订单不重复，台词只含单号与订单数', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildDecimalRun(SEED, lv);
      expect(new Set(rounds.map((r) => r.milli)).size).toBe(rounds.length);
      rounds.forEach((r, i) => {
        expect(r.orderLine).toContain('第 ' + (i + 1) + ' 单');
        expect(r.orderLine).toContain(r.text);
        const nums = r.orderLine.match(/\d+(?:\.\d+)?/g) ?? [];
        expect(nums).toEqual([String(r.id), r.text]);
      });
    }
  });

  it('formatMilli 与 decDigits 的边界', () => {
    expect(formatMilli(5)).toBe('0.005');
    expect(formatMilli(50)).toBe('0.05');
    expect(formatMilli(345)).toBe('0.345');
    expect(formatMilli(1000)).toBe('1');
    expect(formatMilli(3450)).toBe('3.45');
    expect(formatMilli(10000)).toBe('10');
    expect(decDigits(3450)).toEqual([0, 5, 4, 3]);
    expect(decDigits(7)).toEqual([7, 0, 0, 0]);
    expect(DEC_BUCKET_CAP).toBe(9);
  });

  it('最坏步数留足余量，档位钳制', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = decConfig(lv);
      expect(cfg.goal * 36).toBeLessThanOrEqual(MAX_DEC_ACTIONS);
    }
    expect(normalizeDecLevel(undefined)).toBe(1);
    expect(normalizeDecLevel(0)).toBe(1);
    expect(normalizeDecLevel(2.7)).toBe(2);
    expect(normalizeDecLevel(99)).toBe(3);
  });
});
