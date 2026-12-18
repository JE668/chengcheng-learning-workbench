/**
 * 冒险地图（闯关地图）的纯逻辑：解锁阶梯、通关状态、星星与「下一个目标」。
 * 只做计算，不碰 DOM / localStorage —— 页面负责读数据，测试直接喂数据。
 */
import { games } from '@/lib/moko';

export interface GameStat {
  /** 历史最佳分，0 表示还没通关 */
  best: number;
  /** 累计局数 */
  plays: number;
  /** 当前记忆档位（1 起） */
  level: number;
}

export type StarCount = 0 | 1 | 2 | 3;

/** 解锁阶梯：前 3 关常开，之后每关需 +5 繁荣度。 */
export function requiredProsperity(index: number): number {
  return index <= 2 ? 0 : (index - 2) * 5;
}

/**
 * 星星规则（与分数绝对值无关，避免不同游戏的量纲打架）：
 * - 0 星：还没通关；
 * - 1 星：通关一次；
 * - 2 星：玩满 3 局；
 * - 3 星：玩满 6 局且已升到第 2 档以上。
 */
export function starsFor(stat: GameStat): StarCount {
  if (stat.best <= 0) return 0;
  if (stat.plays >= 6 && stat.level >= 2) return 3;
  if (stat.plays >= 3) return 2;
  return 1;
}

export interface LevelStatus {
  id: string;
  title: string;
  index: number;
  need: number;
  unlocked: boolean;
  shortfall: number;
  best: number;
  plays: number;
  level: number;
  cleared: boolean;
  stars: StarCount;
}

/** 把「每局统计 + 繁荣度」摊平成 22 个关卡的展示状态。 */
export function levelStatuses(stats: Record<string, GameStat>, prosperity: number): LevelStatus[] {
  return games.map((g, i) => {
    const need = requiredProsperity(i);
    const stat = stats[g.id] ?? { best: 0, plays: 0, level: 1 };
    return {
      id: g.id,
      title: g.title,
      index: i,
      need,
      unlocked: prosperity >= need,
      shortfall: Math.max(0, need - prosperity),
      best: stat.best,
      plays: stat.plays,
      level: stat.level,
      cleared: stat.best > 0,
      stars: starsFor(stat),
    };
  });
}

export interface MapSummary {
  total: number;
  cleared: number;
  stars: number;
  /** 下一个要去的关卡下标；null 表示能玩的都满星了 */
  nextIndex: number | null;
  allCleared: boolean;
}

export function mapSummary(list: LevelStatus[]): MapSummary {
  const cleared = list.filter((l) => l.cleared).length;
  const stars = list.reduce((sum, l) => sum + l.stars, 0);
  const fresh = list.find((l) => l.unlocked && !l.cleared);
  const polish = list.find((l) => l.unlocked && l.cleared && l.stars < 3);
  const nextIndex = fresh ? fresh.index : polish ? polish.index : null;
  return {
    total: list.length,
    cleared,
    stars,
    nextIndex,
    allCleared: list.length > 0 && cleared === list.length,
  };
}

/** 星级展示：'★★☆' 这种，交给视图直接用。 */
export function starMarks(stars: StarCount): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}
