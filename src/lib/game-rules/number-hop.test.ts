import { describe, expect, it } from 'vitest';
import { HOP_LEVELS, buildHopRun, normalizeHopLevel, type HopRound } from './number-hop';

/** 用不超过 hops 张卡能不能正好凑到 target（服务端只认落点，这里验证题目一定有解）。 */
function solvable(round: HopRound, hops: number): boolean {
  const dfs = (i: number, sum: number, left: number): boolean => {
    if (sum === round.target) return true;
    if (left <= 0 || sum > round.target || i >= round.cards.length) return false;
    return dfs(i + 1, sum + round.cards[i], left - 1) || dfs(i + 1, sum, left);
  };
  return dfs(0, 0, hops);
}

describe('number-hop 规则层', () => {
  it('同一个种子生成同一局', () => {
    expect(buildHopRun(1234, 1)).toEqual(buildHopRun(1234, 1));
    expect(buildHopRun(1234, 3)).toEqual(buildHopRun(1234, 3));
  });

  it('三档站数与跳数上限符合配置，且每站都有解', () => {
    HOP_LEVELS.forEach((cfg, i) => {
      const rounds = buildHopRun(88 + i, i + 1);
      expect(rounds).toHaveLength(cfg.goal);
      for (const round of rounds) {
        expect(round.target).toBeGreaterThan(0);
        expect(round.target).toBeLessThanOrEqual(cfg.maxStep * 3);
        // 正确解 2~3 张卡 + 干扰卡
        expect(round.cards.length).toBeGreaterThanOrEqual(cfg.decoys + 2);
        expect(solvable(round, cfg.hops)).toBe(true);
      }
    });
  });

  it('同一局里站牌不重复，卡片都是正整数', () => {
    const rounds = buildHopRun(4321, 3);
    const targets = rounds.map((r) => r.target);
    expect(new Set(targets).size).toBe(targets.length);
    for (const round of rounds) {
      for (const card of round.cards) {
        expect(Number.isInteger(card)).toBe(true);
        expect(card).toBeGreaterThan(0);
      }
    }
  });

  it('站牌提示只说目标数字，不给现成的加法算式', () => {
    const rounds = buildHopRun(777, 2);
    for (const round of rounds) {
      expect(round.prompt).toContain(String(round.target));
      expect(round.prompt).toContain('正好落到');
      expect(round.prompt).not.toContain('+');
    }
  });

  it('档位越界一律钳到 1~3', () => {
    expect(normalizeHopLevel(undefined)).toBe(1);
    expect(normalizeHopLevel(0)).toBe(1);
    expect(normalizeHopLevel(-2)).toBe(1);
    expect(normalizeHopLevel(2.7)).toBe(2);
    expect(normalizeHopLevel(9)).toBe(3);
    expect(buildHopRun(9, 0)).toHaveLength(HOP_LEVELS[0].goal);
    expect(buildHopRun(9, 99)).toHaveLength(HOP_LEVELS[2].goal);
  });

  it('同一档不同种子会出不同的题', () => {
    const a = buildHopRun(11, 1).map((r) => r.target + ':' + r.cards.join(','));
    const b = buildHopRun(12, 1).map((r) => r.target + ':' + r.cards.join(','));
    expect(a).not.toEqual(b);
  });
});
