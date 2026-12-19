import { describe, it, expect } from 'vitest';
import {
  ANTONYM_PAIRS,
  BRIDGE_LEVELS,
  buildBridgeRun,
  normalizeBridgeLevel,
  pairById,
} from '@/lib/game-rules/antonym-bridge';

const SEED = 777;

describe('antonym-bridge 规则层', () => {
  it('同一种子造出来的桥完全一样，换种子就换题', () => {
    const a = buildBridgeRun(SEED, 1);
    const b = buildBridgeRun(SEED, 1);
    const c = buildBridgeRun(SEED + 1, 1);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('三档桥数与木牌数对得上', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = BRIDGE_LEVELS[lv - 1];
      const rounds = buildBridgeRun(SEED, lv);
      expect(rounds.length).toBe(cfg.goal);
      for (const r of rounds) expect(r.options.length).toBe(cfg.options);
    }
  });

  it('每轮木牌里正好有一张是反义词，其余既不等于答案也不等于左岸词', () => {
    for (const lv of [1, 2, 3]) {
      for (const round of buildBridgeRun(SEED, lv)) {
        const hits = round.options.filter((o) => o === round.pair.right);
        expect(hits.length).toBe(1);
        expect(new Set(round.options).size).toBe(round.options.length);
        for (const o of round.options) {
          if (o === round.pair.right) continue;
          expect(o).not.toBe(round.pair.left);
        }
      }
    }
  });

  it('同一局里不会出现两座一模一样的桥', () => {
    for (const lv of [1, 2, 3]) {
      const ids = buildBridgeRun(SEED, lv).map((r) => r.pair.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('提示只写左岸的词，不把反义词说破', () => {
    for (const round of buildBridgeRun(SEED, 1)) {
      expect(round.prompt).toContain(round.pair.left);
      expect(round.prompt).toContain('反义词');
      expect(round.prompt).not.toContain(round.pair.right);
    }
  });

  it('档位钳制与词表自洽', () => {
    expect(normalizeBridgeLevel(undefined)).toBe(1);
    expect(normalizeBridgeLevel(0)).toBe(1);
    expect(normalizeBridgeLevel(2.9)).toBe(2);
    expect(normalizeBridgeLevel(9)).toBe(3);
    const ids = ANTONYM_PAIRS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lv of [1, 2, 3]) {
      const enough = ANTONYM_PAIRS.filter((p) => p.level <= lv).length;
      expect(enough).toBeGreaterThanOrEqual(BRIDGE_LEVELS[lv - 1].goal);
    }
    const first = ANTONYM_PAIRS[0];
    expect(pairById(first.id)).toEqual(first);
    expect(pairById('nope')).toBeUndefined();
  });
});
