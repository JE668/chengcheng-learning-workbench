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

/** 关卡所在层的繁荣度门槛（层未分层时退回 0）。 */
export function requiredProsperity(index: number): number {
  const g = games[index];
  if (!g) return 0;
  const li = layerIndexOf(g.id);
  return li >= 0 ? MAP_LAYERS[li].prosperity : 0;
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
  /** 所在主题层（0 基），-1 表示没被分到任何层 */
  layerIndex: number;
  layerTitle: string;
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
  const layers = layerStatuses(stats, prosperity);
  return games.map((g, i) => {
    const li = layerIndexOf(g.id);
    const layer = li >= 0 ? layers[li] : undefined;
    const stat = stats[g.id] ?? { best: 0, plays: 0, level: 1 };
    const need = layer ? layer.needProsperity : requiredProsperity(i);
    return {
      id: g.id,
      title: g.title,
      index: i,
      layerIndex: li,
      layerTitle: layer ? layer.title : '',
      need,
      unlocked: layer ? layer.unlocked : prosperity >= need,
      shortfall: layer ? layer.prosperityShortfall : Math.max(0, need - prosperity),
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
  /** 下一个要去的关卡 id（页面高亮用，跨层更稳） */
  nextId: string | null;
  allCleared: boolean;
}

export function mapSummary(list: LevelStatus[]): MapSummary {
  const cleared = list.filter((l) => l.cleared).length;
  const stars = list.reduce((sum, l) => sum + l.stars, 0);
  const fresh = list.find((l) => l.unlocked && !l.cleared);
  const polish = list.find((l) => l.unlocked && l.cleared && l.stars < 3);
  // 直接留引用：index 是游戏表下标，不等于 list 里的位置，用 list[index] 取会串到别的关。
  const next = fresh ?? polish ?? null;
  return {
    total: list.length,
    cleared,
    stars,
    nextIndex: next ? next.index : null,
    nextId: next ? next.id : null,
    allCleared: list.length > 0 && cleared === list.length,
  };
}

/** 星级展示：'★★☆' 这种，交给视图直接用。 */
export function starMarks(stars: StarCount): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

/**
 * 冒险地图分层：31 个关卡分成 5 个主题区。
 * 进一层要两个条件：上一层通关够 60%，且城堡繁荣度到线。
 * 层一开，层内关卡全部可玩 —— 关卡不再是单点解锁，避免「繁荣度 140 才玩到最后一关」。
 */
export interface MapLayer {
  id: string;
  title: string;
  subtitle: string;
  gameIds: string[];
  /** 进入这一层需要的繁荣度（第一层 0） */
  prosperity: number;
}

export const MAP_LAYERS: MapLayer[] = [
  {
    id: 'pinyin',
    title: '拼音码头',
    subtitle: '声母韵母、声调拼读与英语启蒙',
    prosperity: 0,
    gameIds: [
      'pinyin-eliminate',
      'pinyin-spell',
      'tone-detective',
      'tone-slide',
      'letter-adventure',
      'word-chain',
      'sentence-train',
    ],
  },
  {
    id: 'words',
    title: '字词集市',
    subtitle: '认字、偏旁拼字与听音取词',
    prosperity: 10,
    gameIds: [
      'character-match',
      'hanzi-signshop',
      'stroke-line',
      'word-match',
      'word-bake',
      'measure-post',
      'radical-forge',
      'antonym-bridge',
    ],
  },
  {
    id: 'numbers',
    title: '算术工坊',
    subtitle: '数感、凑十与量感',
    prosperity: 25,
    gameIds: [
      'math-challenge',
      'count-challenge',
      'make-ten',
      'compare-balance',
      'money-shop',
      'clock-shop',
      'beat-math',
      'angle-magic',
      'number-hop',
      'time-teller',
    ],
  },
  {
    id: 'cases',
    title: '案卷与工厂街',
    subtitle: '位值进阶、查案推理与生态电学',
    prosperity: 45,
    gameIds: [
      'food-chain',
      'light-circuit',
      'magnet-poles',
      'shadow-clock',
      'float-sink',
      'shadow-measure',
      'liquid-layers',
      'production-chain',
      'decimal-chain',
      'equation-detective',
      'sudoku-isle',
      'typo-detective',
      'courtroom-reaction',
      'story-fork',
      'idiom-duel',
    ],
  },
  {
    id: 'training',
    title: '守城训练场',
    subtitle: '专注、记忆、对局与对抗',
    prosperity: 70,
    gameIds: [
      'schulte',
      'spot-difference',
      'sound-memory',
      'oral-master',
      'parcel-sort',
      'castle-defense',
      'xiangqi-daily',
    ],
  },
];

/** 上一层要通关到这个比例，下一层才开。 */
export const LAYER_UNLOCK_RATIO = 0.6;

/** 每个游戏属于第几层（0 基）；找不到返回 -1。 */
export function layerIndexOf(gameId: string): number {
  return MAP_LAYERS.findIndex((l) => l.gameIds.includes(gameId));
}

export interface LayerStatus {
  index: number;
  id: string;
  title: string;
  subtitle: string;
  total: number;
  cleared: number;
  stars: number;
  unlocked: boolean;
  needProsperity: number;
  prosperityShortfall: number;
  /** 还差几关通关上一层 */
  clearedShortfall: number;
  /** 没开的原因：none / cleared / prosperity */
  blockedBy: 'none' | 'cleared' | 'prosperity';
}

const ZERO_STAT: GameStat = { best: 0, plays: 0, level: 1 };

export function layerStatuses(stats: Record<string, GameStat>, prosperity: number): LayerStatus[] {
  const out: LayerStatus[] = [];
  for (let i = 0; i < MAP_LAYERS.length; i += 1) {
    const layer = MAP_LAYERS[i];
    const total = layer.gameIds.length;
    const cleared = layer.gameIds.filter((id) => (stats[id] ?? ZERO_STAT).best > 0).length;
    const stars = layer.gameIds.reduce((sum, id) => sum + starsFor(stats[id] ?? ZERO_STAT), 0);
    const prev = out[i - 1];
    const needCleared = prev ? Math.ceil(prev.total * LAYER_UNLOCK_RATIO) : 0;
    const clearedShortfall = prev ? Math.max(0, needCleared - prev.cleared) : 0;
    const prosperityShortfall = Math.max(0, layer.prosperity - prosperity);
    const blockedBy: LayerStatus['blockedBy'] =
      clearedShortfall > 0 ? 'cleared' : prosperityShortfall > 0 ? 'prosperity' : 'none';
    out.push({
      index: i + 1,
      id: layer.id,
      title: layer.title,
      subtitle: layer.subtitle,
      total,
      cleared,
      stars,
      unlocked: blockedBy === 'none',
      needProsperity: layer.prosperity,
      prosperityShortfall,
      clearedShortfall,
      blockedBy,
    });
  }
  return out;
}
