import { describe, it, expect } from 'vitest';
import {
  GOODS,
  MONEY_LEVELS,
  buildMoneyRun,
  coinCount,
  formatFen,
  greedyCoins,
  normalizeMoneyLevel,
  runRevenue,
} from '@/lib/game-rules/money-shop';

describe('money-shop 规则层', () => {
  it('同 seed 出同一批订单，不同 seed 不一样', () => {
    const a = buildMoneyRun(777, 1);
    const b = buildMoneyRun(777, 1);
    expect(a.map((r) => r.good.id)).toEqual(b.map((r) => r.good.id));
    expect(a.map((r) => r.paid)).toEqual(b.map((r) => r.paid));
    const c = buildMoneyRun(20261218, 1);
    const same = a.every((r, i) => r.good.id === c[i].good.id && r.paid === c[i].paid);
    expect(same).toBe(false);
  });

  it('三档的订单数量与上限各自正确', () => {
    expect(buildMoneyRun(1, 1)).toHaveLength(3);
    expect(buildMoneyRun(1, 2)).toHaveLength(4);
    expect(buildMoneyRun(1, 3)).toHaveLength(5);
    expect(MONEY_LEVELS[0].hearts).toBe(4);
    expect(MONEY_LEVELS[2].hearts).toBe(3);
  });

  it('同一局不重复同一个商品', () => {
    const ids = buildMoneyRun(42, 3).map((r) => r.good.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每一单的找零都能用 1 元 / 5 角 / 1 角 凑出来', () => {
    for (const level of [1, 2, 3]) {
      for (const r of buildMoneyRun(99, level)) {
        expect(r.paid).toBeGreaterThan(r.price);
        expect(r.change % 10).toBe(0);
        expect(greedyCoins(r.change).length).toBe(r.optimal);
        expect(r.optimal).toBeGreaterThan(0);
      }
    }
  });

  it('难度按档位收紧硬币枚数', () => {
    for (const r of buildMoneyRun(5, 1)) expect(r.maxCoins).toBe(99);
    for (const r of buildMoneyRun(5, 2)) expect(r.maxCoins).toBe(r.optimal + 1);
    for (const r of buildMoneyRun(5, 3)) expect(r.maxCoins).toBe(r.optimal);
  });

  it('贪心给出最少硬币（人民币面额是标准十进制）', () => {
    expect(greedyCoins(270)).toEqual([100, 100, 50, 10, 10]);
    expect(coinCount(270)).toBe(5);
    expect(greedyCoins(40)).toEqual([10, 10, 10, 10]);
    expect(greedyCoins(500)).toEqual([100, 100, 100, 100, 100]);
    expect(greedyCoins(35)).toEqual([]);
  });

  it('金额文案读得懂', () => {
    expect(formatFen(270)).toBe('2 元 7 角');
    expect(formatFen(500)).toBe('5 元');
    expect(formatFen(50)).toBe('5 角');
    expect(formatFen(0)).toBe('0 角');
  });

  it('营业额是各单单价之和', () => {
    const rounds = buildMoneyRun(11, 2);
    const expected = rounds.reduce((s, r) => s + r.price, 0);
    expect(runRevenue(rounds)).toBe(expected);
  });

  it('等级钳制在 1..3', () => {
    expect(normalizeMoneyLevel(0)).toBe(1);
    expect(normalizeMoneyLevel(-5)).toBe(1);
    expect(normalizeMoneyLevel(2)).toBe(2);
    expect(normalizeMoneyLevel(9)).toBe(3);
    expect(normalizeMoneyLevel(Number.NaN)).toBe(1);
  });

  it('商品池覆盖三档，且价格都大于 0', () => {
    expect(GOODS.length).toBeGreaterThanOrEqual(18);
    for (const g of GOODS) expect(g.price).toBeGreaterThan(0);
    expect(GOODS.some((g) => g.price <= MONEY_LEVELS[0].priceMax)).toBe(true);
  });
});
