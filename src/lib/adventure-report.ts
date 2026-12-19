/**
 * 家长看板的「冒险地图进度」数据。
 *
 * 孩子端的冒险地图把 32 个小游戏分成 5 个主题区，按 60% 通关解锁下一区，
 * 每区通关到 60% 还能领一枚展示奖励。这些状态此前只在孩子端可见，
 * 家长只能问「你现在打到哪了」。
 *
 * 这里不改口径：直接复用孩子端的两份纯函数（adventure-map 的逐关/逐层状态、
 * adventure-rewards 的奖励状态），只把结果翻译成家长要的三件事：
 *   ① 总进度（通关数 / 星星 / 繁荣度）
 *   ② 每区进度与奖励（已领 / 差几关能领）
 *   ③ 下一关是哪个游戏（家长想陪玩时知道点哪个）
 *
 * 只读、纯函数、不看时钟：RSC 里直接调用，测试里直接断言。
 */
import {
  MAP_LAYERS,
  layerStatuses,
  levelStatuses,
  mapSummary,
  type GameStat,
} from '@/lib/adventure-map';
import { layerRewardStatuses, rewardSummary } from '@/lib/adventure-rewards';
import { games } from '@/lib/moko';

export interface AdventureLayerRow {
  /** 1 基区号，和孩子端横幅上的「第 N 区」一致 */
  index: number;
  id: string;
  title: string;
  cleared: number;
  total: number;
  stars: number;
  unlocked: boolean;
  rewardTitle: string;
  rewardEmoji: string;
  claimed: boolean;
  /** 还差几关能领奖励；0 表示已达标 */
  remaining: number;
}

export interface AdventureReport {
  layers: AdventureLayerRow[];
  cleared: number;
  total: number;
  stars: number;
  maxStars: number;
  prosperity: number;
  claimedRewards: number;
  totalRewards: number;
  claimableRewards: number;
  /** 下一个还没通关的游戏名；全通关为 null */
  nextTitle: string | null;
}

function gameTitle(id: string): string {
  return games.find((g) => g.id === id)?.title ?? id;
}

/** 把「逐关成绩 + 繁荣度 + 已领奖励」摊平成家长看板要的一份摘要。 */
export function buildAdventureReport(
  stats: Record<string, GameStat>,
  prosperity: number,
  claimed: readonly string[]
): AdventureReport {
  const levels = levelStatuses(stats, prosperity);
  const layers = layerStatuses(stats, prosperity);
  const summary = mapSummary(levels);
  const rewards = layerRewardStatuses(layers, claimed);
  const rewardBox = rewardSummary(rewards);
  // 「下一个」按地图的展示顺序（区 → 区内 gameIds）挑，而不是按游戏表顺序，
  // 否则新加进某一区的游戏会插队成为「下一关」。
  const byId = new Map(levels.map((l) => [l.id, l]));
  const nextLevel = MAP_LAYERS.flatMap((l) => l.gameIds)
    .map((id) => byId.get(id))
    .find((l) => l !== undefined && !l.cleared && l.unlocked);

  return {
    layers: layers.map((layer, i) => {
      const reward = rewards[i];
      return {
        index: layer.index,
        id: layer.id,
        title: layer.title,
        cleared: layer.cleared,
        total: layer.total,
        stars: layer.stars,
        unlocked: layer.unlocked,
        rewardTitle: reward?.title ?? layer.title,
        rewardEmoji: reward?.emoji ?? '🎁',
        claimed: Boolean(reward?.claimed),
        remaining: reward?.remaining ?? 0,
      };
    }),
    cleared: summary.cleared,
    total: summary.total,
    stars: summary.stars,
    maxStars: summary.total * 3,
    prosperity: Math.max(0, Math.trunc(Number(prosperity) || 0)),
    claimedRewards: rewardBox.claimed,
    totalRewards: rewardBox.total || MAP_LAYERS.length,
    claimableRewards: rewardBox.claimable,
    nextTitle: nextLevel ? gameTitle(nextLevel.id) : null,
  };
}
