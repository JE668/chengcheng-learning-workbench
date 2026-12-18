import { describe, it, expect } from 'vitest';
import {
  CHAIN_BUCKET_CAP,
  CHAIN_LEVELS,
  MAX_CHAIN_ACTIONS,
  buildChainRun,
  chainConfig,
  chainDigits,
  chainNeed,
  chainOrderLine,
  chainValue,
  normalizeChainLevel,
} from '@/lib/game-rules/production-chain';

describe('十进制装桶厂 production-chain 规则层', () => {
  it('同一种子造出同一批订单', () => {
    expect(buildChainRun(4242, 1)).toEqual(buildChainRun(4242, 1));
    expect(buildChainRun(4242, 1).map((r) => r.target)).not.toEqual(
      buildChainRun(4243, 1).map((r) => r.target)
    );
  });

  it('三档单数与容错次数', () => {
    expect(CHAIN_LEVELS.map((c) => c.goal)).toEqual([8, 10, 12]);
    expect(CHAIN_LEVELS.map((c) => c.misses)).toEqual([3, 3, 2]);
    for (const lv of [1, 2, 3]) {
      const cfg = chainConfig(lv);
      expect(buildChainRun(777, lv)).toHaveLength(cfg.goal);
    }
  });

  it('每单的目标数落在本档区间，且拆位与位值倍数对得上', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = chainConfig(lv);
      for (const round of buildChainRun(2026, lv)) {
        expect(round.target).toBeGreaterThanOrEqual(cfg.min);
        expect(round.target).toBeLessThanOrEqual(cfg.max);
        const sum = round.digits.reduce((a, d, place) => a + d * chainValue(place), 0);
        expect(sum).toBe(round.target);
        expect(round.need).toBe(round.digits.reduce((a, b) => a + b, 0));
        for (const d of round.digits) {
          expect(d).toBeGreaterThanOrEqual(0);
          expect(d).toBeLessThanOrEqual(CHAIN_BUCKET_CAP);
        }
      }
    }
  });

  it('同一局里订单不重复，台词只报单号与目标数', () => {
    const rounds = buildChainRun(1234, 3);
    const targets = rounds.map((r) => r.target);
    expect(new Set(targets).size).toBe(targets.length);
    for (const round of rounds) {
      expect(round.orderLine).toContain('第 ' + round.id + ' 单');
      expect(round.orderLine).toContain(String(round.target));
      const numbers = round.orderLine.match(/\d+/g) ?? [];
      expect(numbers).toEqual([String(round.id), String(round.target)]);
    }
  });

  it('拆位与最优步数：3407 拆成 7 个一 / 0 个十 / 4 个百 / 3 个千', () => {
    expect(chainDigits(3407)).toEqual([7, 0, 4, 3]);
    expect(chainNeed(3407)).toBe(14);
    expect(chainDigits(120)).toEqual([0, 2, 1, 0]);
    expect(chainNeed(120)).toBe(3);
    expect(chainValue(0)).toBe(1);
    expect(chainValue(1)).toBe(10);
    expect(chainValue(2)).toBe(100);
    expect(chainValue(3)).toBe(1000);
  });

  it('最坏情况下整局步数仍在重放上限内', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = chainConfig(lv);
      const worst = buildChainRun(9, lv).reduce((a, r) => a + r.need, 0);
      expect(worst).toBeLessThan(MAX_CHAIN_ACTIONS);
      expect(cfg.goal * 36).toBeLessThanOrEqual(MAX_CHAIN_ACTIONS);
    }
  });

  it('档位钳制', () => {
    expect(normalizeChainLevel(undefined)).toBe(1);
    expect(normalizeChainLevel(0)).toBe(1);
    expect(normalizeChainLevel(-2)).toBe(1);
    expect(normalizeChainLevel(2.7)).toBe(2);
    expect(normalizeChainLevel(9)).toBe(3);
    expect(chainConfig(3)).toBe(CHAIN_LEVELS[2]);
    expect(chainOrderLine(0, 42)).toContain('第 1 单');
  });
});
