/**
 * 家长看板「冒险地图进度」的聚合规则：
 *   - 总通关数 / 星星 / 层奖励都来自孩子端同一套纯函数，不能另算一套
 *   - 每区的「还差几关能领奖励」与孩子端横幅必须一致（60% 取整）
 *   - 下一关标题要指向真正第一个没通关且已解锁的关卡
 */
import { describe, expect, it } from 'vitest';
import { MAP_LAYERS } from '@/lib/adventure-map';
import { buildAdventureReport } from '@/lib/adventure-report';
import { games } from '@/lib/moko';

/** 把某一层的前 n 关标记成「通关过」（best > 0 即算通关） */
function clearLayer(
  layerIndex: number,
  n: number
): Record<string, { best: number; plays: number; level: number }> {
  const out: Record<string, { best: number; plays: number; level: number }> = {};
  for (const id of MAP_LAYERS[layerIndex].gameIds.slice(0, n)) {
    out[id] = { best: 60, plays: 2, level: 1 };
  }
  return out;
}

describe('buildAdventureReport', () => {
  it('一关没过时是干净的空进度，下一关指向地图第一个游戏', () => {
    const r = buildAdventureReport({}, 0, []);
    expect(r.cleared).toBe(0);
    expect(r.total).toBe(games.length);
    expect(r.stars).toBe(0);
    expect(r.maxStars).toBe(games.length * 3);
    expect(r.claimedRewards).toBe(0);
    expect(r.totalRewards).toBe(5);
    expect(r.layers).toHaveLength(5);
    expect(r.nextTitle).toBe(games.find((g) => g.id === MAP_LAYERS[0].gameIds[0])?.title);
  });

  it('第一区打通后第二区仍要繁荣度够才开，开了之后下一关指向第二区首关', () => {
    const stats = clearLayer(0, MAP_LAYERS[0].gameIds.length);
    const poor = buildAdventureReport(stats, 0, []);
    expect(poor.layers[0].cleared).toBe(MAP_LAYERS[0].gameIds.length);
    expect(poor.layers[0].remaining).toBe(0);
    expect(poor.layers[1].unlocked).toBe(false);
    // 第一区打完了但第二区没开：地图上没有「下一个」可去，也不该硬指一个锁着的关卡
    expect(poor.nextTitle).toBeNull();

    const rich = buildAdventureReport(stats, 10, []);
    expect(rich.layers[1].unlocked).toBe(true);
    expect(rich.layers[1].cleared).toBe(0);
    // 「下一个」按地图展示顺序（区 → 区内 gameIds）挑，就是第二区第一关。
    const firstUncleared = games.find((g) => g.id === MAP_LAYERS[1].gameIds[0]);
    expect(rich.nextTitle).toBe(firstUncleared?.title);
  });

  it('已领的层奖励计入「已领 k/5」，其余仍是「还差 n 关」', () => {
    const stats = clearLayer(0, 3);
    const r = buildAdventureReport(stats, 10, ['pinyin']);
    expect(r.claimedRewards).toBe(1);
    expect(r.layers[0].claimed).toBe(true);
    expect(r.layers[0].rewardTitle).toBe('拼音勋章');
    expect(r.layers[1].claimed).toBe(false);
    // 字词集市 N 关，六成 = ceil(N*0.6) 关，一关没过就还差这么多
    const needWords = Math.ceil(MAP_LAYERS[1].gameIds.length * 0.6);
    expect(r.layers[1].remaining).toBe(needWords);
  });

  it('繁荣度取非负整数，脏数据不会让进度条变负', () => {
    expect(buildAdventureReport({}, -8, []).prosperity).toBe(0);
    expect(buildAdventureReport({}, 12.9, []).prosperity).toBe(12);
    expect(buildAdventureReport({}, Number.NaN, []).prosperity).toBe(0);
  });

  it('全部通关时 nextTitle 为 null', () => {
    const stats: Record<string, { best: number; plays: number; level: number }> = {};
    for (const layer of MAP_LAYERS) {
      for (const id of layer.gameIds) stats[id] = { best: 90, plays: 1, level: 2 };
    }
    const r = buildAdventureReport(stats, 100, []);
    expect(r.cleared).toBe(r.total);
    expect(r.nextTitle).toBeNull();
  });
});
