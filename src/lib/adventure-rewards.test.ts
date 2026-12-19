import { afterEach, describe, expect, it } from 'vitest';
import { MAP_LAYERS, LAYER_UNLOCK_RATIO, layerStatuses, type GameStat } from '@/lib/adventure-map';
import {
  LAYER_REWARDS,
  claimLayerReward,
  layerRewardStatuses,
  readClaimedRewards,
  resetLayerRewardsForTests,
  rewardSummary,
} from '@/lib/adventure-rewards';

/** 把某个区的前 n 关标成已通关。 */
function clearFirst(layerId: string, n: number): Record<string, GameStat> {
  const layer = MAP_LAYERS.find((l) => l.id === layerId)!;
  const out: Record<string, GameStat> = {};
  for (const id of layer.gameIds.slice(0, n)) out[id] = { best: 40, plays: 2, level: 1 };
  return out;
}

afterEach(() => {
  resetLayerRewardsForTests();
});

describe('冒险地图层奖励', () => {
  it('每个区都有一枚专属奖励', () => {
    for (const layer of MAP_LAYERS) {
      const r = LAYER_REWARDS[layer.id];
      expect(r).toBeTruthy();
      expect(r.title.length).toBeGreaterThan(1);
      expect(r.emoji.length).toBeGreaterThan(0);
      expect(r.line.length).toBeGreaterThan(4);
    }
    expect(Object.keys(LAYER_REWARDS).length).toBe(MAP_LAYERS.length);
  });

  it('一关没过时五枚都领不到，缺口按 60% 算', () => {
    const list = layerRewardStatuses(layerStatuses({}, 999), []);
    expect(list.length).toBe(5);
    for (const r of list) {
      expect(r.claimed).toBe(false);
      expect(r.claimable).toBe(false);
      expect(r.needCleared).toBe(Math.ceil(r.total * LAYER_UNLOCK_RATIO));
      expect(r.remaining).toBe(r.needCleared);
    }
  });

  it('通关到 60% 就能领，差一关也领不到', () => {
    const need = Math.ceil(MAP_LAYERS[0].gameIds.length * LAYER_UNLOCK_RATIO);
    const enough = layerRewardStatuses(layerStatuses(clearFirst('pinyin', need), 0), []);
    expect(enough[0].remaining).toBe(0);
    expect(enough[0].claimable).toBe(true);
    expect(enough[1].claimable).toBe(false);

    const short = layerRewardStatuses(layerStatuses(clearFirst('pinyin', need - 1), 0), []);
    expect(short[0].remaining).toBe(1);
    expect(short[0].claimable).toBe(false);
  });

  it('层没开门就算通关够也领不到', () => {
    const layer = MAP_LAYERS.find((l) => l.id === 'cases')!;
    const need = Math.ceil(layer.gameIds.length * LAYER_UNLOCK_RATIO);
    const stats = clearFirst('cases', need);
    const list = layerRewardStatuses(layerStatuses(stats, 0), []);
    const cases = list.find((r) => r.id === 'cases')!;
    expect(cases.cleared).toBe(need);
    expect(cases.remaining).toBe(0);
    expect(cases.unlocked).toBe(false);
    expect(cases.claimable).toBe(false);
  });

  it('领过的区不再可领，状态与汇总都跟着变', () => {
    const need = Math.ceil(MAP_LAYERS[0].gameIds.length * LAYER_UNLOCK_RATIO);
    const layers = layerStatuses(clearFirst('pinyin', need), 0);
    const before = layerRewardStatuses(layers, []);
    expect(rewardSummary(before)).toEqual({ total: 5, claimed: 0, claimable: 1 });

    const after = layerRewardStatuses(layers, ['pinyin']);
    expect(after[0].claimed).toBe(true);
    expect(after[0].claimable).toBe(false);
    expect(rewardSummary(after)).toEqual({ total: 5, claimed: 1, claimable: 0 });
  });

  it('领奖写本地留痕，重复领取返回 false', () => {
    resetLayerRewardsForTests();
    expect(readClaimedRewards()).toEqual([]);
    expect(claimLayerReward('pinyin')).toBe(true);
    expect(claimLayerReward('pinyin')).toBe(false);
    expect(claimLayerReward('nope')).toBe(false);
    expect(readClaimedRewards()).toEqual(['pinyin']);
    expect(claimLayerReward('training')).toBe(true);
    expect(readClaimedRewards().sort()).toEqual(['pinyin', 'training']);
  });
});
