/**
 * money-shop「算术便利店」的纯规则层（客户端组件与服务端重放校验共用）。
 *
 * 知识点：部编版一年级下册《认识人民币》——元 / 角 / 分的换算与找零。
 * 玩法骨架参考 Game-Anything 的商店模拟：顾客点单 → 递钱 → 从钱箱凑出找零。
 * 判定的是「找零金额对不对」+「硬币枚数够不够省」，不是选择题。
 *
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

/** 1 元 = 100 分。所有金额都用「分」的整数表示，避免浮点误差。 */
export const FEN_PER_YUAN = 100;

export interface Good {
  id: string;
  name: string;
  emoji: string;
  /** 单价，单位：分 */
  price: number;
}

export const GOODS: Good[] = [
  { id: 'pencil', name: '铅笔', emoji: '✏️', price: 250 },
  { id: 'eraser', name: '橡皮', emoji: '🧽', price: 180 },
  { id: 'ruler', name: '尺子', emoji: '📏', price: 200 },
  { id: 'notebook', name: '本子', emoji: '📒', price: 450 },
  { id: 'crayon', name: '蜡笔', emoji: '🖍️', price: 280 },
  { id: 'sticker', name: '贴纸', emoji: '🌟', price: 90 },
  { id: 'balloon', name: '气球', emoji: '🎈', price: 120 },
  { id: 'icebar', name: '冰棒', emoji: '🍡', price: 150 },
  { id: 'cookie', name: '饼干', emoji: '🍪', price: 320 },
  { id: 'milk', name: '牛奶', emoji: '🥛', price: 500 },
  { id: 'juice', name: '果汁', emoji: '🧃', price: 420 },
  { id: 'bread', name: '面包', emoji: '🥖', price: 640 },
  { id: 'apple-red', name: '苹果', emoji: '🍎', price: 80 },
  { id: 'orange', name: '橘子', emoji: '🍊', price: 110 },
  { id: 'candy', name: '水果糖', emoji: '🍬', price: 730 },
  { id: 'toy-car', name: '玩具车', emoji: '🚗', price: 960 },
  { id: 'ball', name: '小皮球', emoji: '⚽', price: 350 },
  { id: 'brush', name: '水彩笔', emoji: '🖌️', price: 580 },
];

/** 钱箱里能用的三种硬币（分）。人民币面额是标准十进制，贪心就是最优解。 */
export const COIN_VALUES = [100, 50, 10] as const;

export const COIN_LABEL: Record<number, string> = {
  '100': '1 元',
  '50': '5 角',
  '10': '1 角',
};

/** 顾客递来的纸币（分）。一年级只用 10 元 / 5 元 / 2 元 三种。 */
export const NOTES = [1000, 500, 200] as const;

export interface MoneyLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要收几单 */
  goal: number;
  /** 几颗「好评」，错一单掉一颗，掉光收摊 */
  hearts: number;
  priceMin: number;
  priceMax: number;
  /** 顾客可能递来的纸币 */
  paidChoices: number[];
  /** free = 不限枚数；plus1 = 最多比最优多一枚；exact = 必须是最优枚数 */
  coinLimit: 'free' | 'plus1' | 'exact';
}

export const MONEY_LEVELS: MoneyLevelConfig[] = [
  {
    name: '学徒',
    title: '学徒收银',
    tag: '3 单 · 4 颗好评 · 随便找',
    goal: 3,
    hearts: 4,
    priceMin: 150,
    priceMax: 500,
    paidChoices: [500],
    coinLimit: 'free',
  },
  {
    name: '店员',
    title: '店员顶班',
    tag: '4 单 · 4 颗好评 · 最多多一枚',
    goal: 4,
    hearts: 4,
    priceMin: 90,
    priceMax: 580,
    paidChoices: [500, 1000],
    coinLimit: 'plus1',
  },
  {
    name: '店长',
    title: '店长开店',
    tag: '5 单 · 3 颗好评 · 必须最省硬币',
    goal: 5,
    hearts: 3,
    priceMin: 80,
    priceMax: 960,
    paidChoices: [500, 1000],
    coinLimit: 'exact',
  },
];

export const MONEY_BASE_SCORE = 12;
export const MONEY_OPTIMAL_BONUS = 6;
export const MONEY_BONUS_PER_STREAK = 3;
export const MONEY_WIN_HEART_BONUS = 10;

/** 用最少的硬币凑出这笔钱；凑不出来（不是 10 分的整数倍）返回空数组。 */
export function greedyCoins(fen: number): number[] {
  const out: number[] = [];
  let rest = Math.max(0, Math.floor(fen));
  for (const v of COIN_VALUES) {
    while (rest >= v) {
      out.push(v);
      rest -= v;
    }
  }
  if (rest !== 0) return [];
  return out;
}

export function coinCount(fen: number): number {
  return greedyCoins(fen).length;
}

/** 270 → '2 元 7 角'；50 → '5 角'；500 → '5 元'。 */
export function formatFen(fen: number): string {
  const n = Math.max(0, Math.floor(fen));
  const y = Math.floor(n / FEN_PER_YUAN);
  const j = Math.round((n % FEN_PER_YUAN) / 10);
  if (y > 0 && j > 0) return y + ' 元 ' + j + ' 角';
  if (y > 0) return y + ' 元';
  return j + ' 角';
}

export interface MoneyRound {
  good: Good;
  /** 单价（分） */
  price: number;
  /** 顾客递来的纸币（分） */
  paid: number;
  /** 应该找的钱（分） */
  change: number;
  /** 最省硬币的枚数 */
  optimal: number;
  /** 这一单最多允许几枚硬币 */
  maxCoins: number;
}

export function normalizeMoneyLevel(level: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n)) return 1;
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

/**
 * 按种子生成一局的订单序列。同一 seed 永远出同一批订单（可复盘、可服务端重放）。
 * 同一局内不重复同一个商品，避免连续两单都是糖果。
 */
export function buildMoneyRun(seed: number, level: number, focus?: string): MoneyRound[] {
  const lv = normalizeMoneyLevel(level);
  const cfg = MONEY_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = GOODS.filter((g) => g.price >= cfg.priceMin && g.price <= cfg.priceMax);
  const used = new Set<string>();
  const rounds: MoneyRound[] = [];
  for (let i = 0; i < cfg.goal; i++) {
    const fresh = pool.filter((g) => !used.has(g.id));
    const list = fresh.length > 0 ? fresh : pool;
    const good = list[rng.int(0, list.length - 1)];
    used.add(good.id);
    const paidPool = cfg.paidChoices.filter((v) => v > good.price);
    const paid = paidPool.length > 0 ? paidPool[rng.int(0, paidPool.length - 1)] : 1000;
    const change = paid - good.price;
    const optimal = coinCount(change);
    const maxCoins =
      cfg.coinLimit === 'free' ? 99 : cfg.coinLimit === 'plus1' ? optimal + 1 : optimal;
    rounds.push({ good, price: good.price, paid, change, optimal, maxCoins });
  }
  return focusFirst(rounds, focus ?? '', moneyTag);
}

/** 一单的营业额（分），用于结算页展示。 */
export function runRevenue(rounds: MoneyRound[]): number {
  return rounds.reduce((sum, r) => sum + r.price, 0);
}

/** 复盘用的题型标签：找零要不要跨元角。 */
export function moneyTag(round: MoneyRound): string {
  if (round.change % 100 === 0) return '整元找零';
  if (round.change < 100) return '几角找零';
  return '元角一起找';
}
