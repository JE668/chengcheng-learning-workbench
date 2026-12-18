/**
 * 包裹分拣站（parcel-sort）规则层 —— 纯函数，服务端可直接调用。
 *
 * 学科规则 = 算法直觉：同一批包裹，两种分法差多少步？
 *   ① 一个个找：传送带上的包裹不标分区，只能挨个猜，猜错卷胶带。
 *   ② 先分类：所有包裹分区看得见，按桶归位再一次送走。
 * 结算页把两段的步数并排放，孩子自己看出「先分类」快多少。
 *
 * 不得引入 React / DOM / Math.random / Date：服务端 game-verify 要按同一种子重放判分。
 */
import { makeRng } from '@/lib/ga-engine';

export type BinId = 'food' | 'book' | 'toy';

export interface Bin {
  id: BinId;
  name: string;
  emoji: string;
  /** 桶身主色（写进 style，不用动态 tailwind 类） */
  color: string;
  /** 桶身浅色 */
  soft: string;
}

export const BINS: Bin[] = [
  { id: 'food', name: '吃的', emoji: '🥫', color: '#dc2626', soft: '#fee2e2' },
  { id: 'book', name: '读的', emoji: '📚', color: '#2563eb', soft: '#dbeafe' },
  { id: 'toy', name: '玩的', emoji: '🧸', color: '#d97706', soft: '#fef3c7' },
];

export function binOf(id: BinId): Bin {
  const found = BINS.find((b) => b.id === id);
  return found ?? BINS[0];
}

export function binIndex(id: BinId): number {
  return Math.max(
    0,
    BINS.findIndex((b) => b.id === id)
  );
}

export interface ParcelItem {
  id: string;
  emoji: string;
  name: string;
  bin: BinId;
}

export const PARCELS: ParcelItem[] = [
  { id: 'milk', emoji: '🥛', name: '牛奶', bin: 'food' },
  { id: 'bread', emoji: '🍞', name: '面包', bin: 'food' },
  { id: 'apple', emoji: '🍎', name: '苹果', bin: 'food' },
  { id: 'juice', emoji: '🧃', name: '果汁', bin: 'food' },
  { id: 'picture', emoji: '📖', name: '绘本', bin: 'book' },
  { id: 'textbook', emoji: '📚', name: '课本', bin: 'book' },
  { id: 'story', emoji: '📕', name: '故事书', bin: 'book' },
  { id: 'dictionary', emoji: '📘', name: '字典', bin: 'book' },
  { id: 'bear', emoji: '🧸', name: '小熊', bin: 'toy' },
  { id: 'car', emoji: '🚗', name: '小车', bin: 'toy' },
  { id: 'yoyo', emoji: '🪀', name: '悠悠球', bin: 'toy' },
  { id: 'ball', emoji: '⚽', name: '皮球', bin: 'toy' },
];

export function parcelById(id: string): ParcelItem | undefined {
  return PARCELS.find((p) => p.id === id);
}

export interface ParcelLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 一批几件 */
  count: number;
  /** 开局几卷胶带（答错一次用一卷） */
  tape: number;
}

export const PARCEL_LEVELS: ParcelLevelConfig[] = [
  { name: '学徒', title: '分拣学徒', tag: '6 件包裹 · 4 卷胶带', count: 6, tape: 4 },
  { name: '伙计', title: '分拣伙计', tag: '8 件包裹 · 4 卷胶带', count: 8, tape: 4 },
  { name: '站长', title: '分拣站长', tag: '10 件包裹 · 3 卷胶带', count: 10, tape: 3 },
];

/**
 * 两段的基础分必须相同：客户端 useGaRun 只有一个 base，服务端重放要与之逐题对齐，
 * 两段的差别体现在「步数」和「一件没放错」的奖励上。
 */
export const PARCEL_BRUTE_SCORE = 12;
export const PARCEL_SORT_SCORE = 12;
export const PARCEL_STREAK_BONUS = 2;
/** 第二阶段一件没放错 */
export const PARCEL_CLEAN_BONUS = 20;
/** 收摊时每剩一卷胶带 */
export const PARCEL_WIN_TAPE_BONUS = 10;

export interface ParcelBatch {
  /** 这一批包裹（顺序即传送带顺序） */
  parcels: ParcelItem[];
  /** 第一阶段要依次找的分区 */
  order: BinId[];
  /** 每个分区各有几件 */
  counts: Record<BinId, number>;
}

export function normalizeParcelLevel(level?: number): 1 | 2 | 3 {
  if (level === 3) return 3;
  if (level === 2) return 2;
  return 1;
}

/** 同一种子 → 同一批包裹（服务端重放判分靠这个） */
export function buildParcelBatch(seed: number, level?: number): ParcelBatch {
  const lv = normalizeParcelLevel(level);
  const cfg = PARCEL_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);

  // 先保证三个分区各来一件，避免「整批只有吃的」这种无聊局
  const picked: ParcelItem[] = BINS.map((b) => {
    const pool = PARCELS.filter((p) => p.bin === b.id);
    return pool[rng.int(0, pool.length - 1)];
  });
  const rest = rng.shuffle(PARCELS.filter((p) => picked.every((q) => q.id !== p.id)));
  while (picked.length < cfg.count && rest.length > 0) {
    const next = rest.pop();
    if (next) picked.push(next);
  }

  const parcels = rng.shuffle(picked);
  const counts: Record<BinId, number> = { food: 0, book: 0, toy: 0 };
  for (const p of parcels) counts[p.bin] += 1;
  const order = rng.shuffle(parcels.map((p) => p.bin));
  return { parcels, order, counts };
}

/** 第一阶段要几步「试」完（按 order 走，运气好就是件数） */
export function bruteSteps(batch: ParcelBatch): number {
  return batch.parcels.length;
}

/** 第二阶段最少几步：每件归位一次 + 每桶送走一次 */
export function sortSteps(batch: ParcelBatch): number {
  const usedBins = BINS.filter((b) => batch.counts[b.id] > 0).length;
  return batch.parcels.length + usedBins;
}

export function orderLine(batch: ParcelBatch): string {
  return '传送带来了一车包裹：' + batch.parcels.length + ' 件，要分成吃的、读的、玩的三种。';
}
