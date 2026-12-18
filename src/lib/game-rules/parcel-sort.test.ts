import { describe, it, expect } from 'vitest';
import {
  BINS,
  PARCEL_LEVELS,
  buildParcelBatch,
  bruteSteps,
  normalizeParcelLevel,
  sortSteps,
} from '@/lib/game-rules/parcel-sort';

const ids = (batch: ReturnType<typeof buildParcelBatch>) =>
  batch.parcels.map((p) => p.id).join(',');

describe('parcel-sort 规则层', () => {
  it('同一种子出同一批包裹，换种子会换局', () => {
    const a = buildParcelBatch(2026, 1);
    const b = buildParcelBatch(2026, 1);
    expect(ids(a)).toBe(ids(b));
    expect(a.order.join(',')).toBe(b.order.join(','));
    const many = new Set<string>();
    for (let s = 1; s <= 20; s++) many.add(ids(buildParcelBatch(s, 2)));
    expect(many.size).toBeGreaterThan(1);
  });

  it('三档的件数与配置一致，且包裹不重复', () => {
    PARCEL_LEVELS.forEach((cfg, i) => {
      const batch = buildParcelBatch(99 + i, i + 1);
      expect(batch.parcels).toHaveLength(cfg.count);
      expect(new Set(batch.parcels.map((p) => p.id)).size).toBe(cfg.count);
      expect(batch.order).toHaveLength(cfg.count);
    });
  });

  it('每批三个分区都至少来一件', () => {
    for (let s = 1; s <= 30; s++) {
      const batch = buildParcelBatch(s, 1);
      for (const bin of BINS) expect(batch.counts[bin.id]).toBeGreaterThan(0);
    }
  });

  it('找单顺序与包裹分区的多集一致', () => {
    for (let s = 1; s <= 20; s++) {
      const batch = buildParcelBatch(s, 3);
      const fromParcels = [...batch.parcels.map((p) => p.bin)].sort().join(',');
      const fromOrder = [...batch.order].sort().join(',');
      expect(fromOrder).toBe(fromParcels);
    }
  });

  it('两段的步数：一个个找 = 件数；先分类 = 件数 + 用到的桶数', () => {
    const batch = buildParcelBatch(7, 2);
    const used = BINS.filter((b) => batch.counts[b.id] > 0).length;
    expect(bruteSteps(batch)).toBe(batch.parcels.length);
    expect(sortSteps(batch)).toBe(batch.parcels.length + used);
    expect(sortSteps(batch)).toBeGreaterThanOrEqual(bruteSteps(batch));
  });

  it('等级钳制', () => {
    expect(normalizeParcelLevel(undefined)).toBe(1);
    expect(normalizeParcelLevel(0)).toBe(1);
    expect(normalizeParcelLevel(2)).toBe(2);
    expect(normalizeParcelLevel(3)).toBe(3);
    expect(normalizeParcelLevel(9)).toBe(1);
  });
});
