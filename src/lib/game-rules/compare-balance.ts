/**
 * compare-balance 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 *
 * GA 改造后的玩法：不再「选 > < =」，而是让孩子**亲手把秤补平**。
 * 左右两盘已经装了不同颗数的宝石，天平按真实差值倾斜；孩子把宝石池里的宝石
 * 一颗一颗放进某一侧，直到两边一样重。差多少颗、往哪边补，全靠看倾斜方向。
 */
import { makeRng } from '@/lib/ga-engine';

export interface BalanceRound {
  /** 左盘初始宝石数 */
  left: number;
  /** 右盘初始宝石数 */
  right: number;
  /** 差多少颗（= |left - right|），也就是「最少要放几颗」 */
  deficit: number;
  /** 哪边重 */
  heavier: 'left' | 'right';
  /** 本轮最多允许放的宝石数，超过就判这一秤作废 */
  cap: number;
  /** 顾客头像 */
  customer: string;
  /** 顾客台词（不直接说差几颗，要自己看） */
  orderLine: string;
}

export interface BalanceLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 一局要称几秤 */
  goal: number;
  /** 一局允许作废几次 */
  hearts: number;
  /** 最少差几颗 / 最多差几颗 */
  minDeficit: number;
  maxDeficit: number;
  /** 单盘最多几颗（决定倾斜幅度） */
  maxPerSide: number;
  /** 宝石池里的宝石数 */
  pool: number;
}

export const BALANCE_LEVELS: BalanceLevelConfig[] = [
  {
    name: '学徒',
    title: '学徒珠宝匠',
    tag: '差 1–2 颗 · 6 秤',
    goal: 6,
    hearts: 4,
    minDeficit: 1,
    maxDeficit: 2,
    maxPerSide: 6,
    pool: 8,
  },
  {
    name: '伙计',
    title: '伙计珠宝匠',
    tag: '差 1–3 颗 · 8 秤',
    goal: 8,
    hearts: 4,
    minDeficit: 1,
    maxDeficit: 3,
    maxPerSide: 8,
    pool: 10,
  },
  {
    name: '店长',
    title: '店长珠宝匠',
    tag: '差 1–4 颗 · 10 秤',
    goal: 10,
    hearts: 3,
    minDeficit: 1,
    maxDeficit: 4,
    maxPerSide: 10,
    pool: 12,
  },
];

/** 每称平一秤的基础分 */
export const BAL_BASE_SCORE = 12;
/** 连击每层 +2 */
export const BAL_STREAK_BONUS = 2;
/** 一颗都没多放的「精准一秤」额外 +8 */
export const BAL_PERFECT_BONUS = 8;
/** 收摊时每剩一次机会 +10 */
export const BAL_WIN_HEART_BONUS = 10;

export function normalizeBalanceLevel(level: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  return (n < 1 ? 1 : n > 3 ? 3 : n) as 1 | 2 | 3;
}

export function balanceConfig(level: number): BalanceLevelConfig {
  return BALANCE_LEVELS[normalizeBalanceLevel(level) - 1];
}

const CUSTOMERS = ['👩', '🧒', '👵', '👨', '🧑‍🎨', '👩‍🦱'];

/** 一秤的顾客台词：只说要求，不说差几颗。 */
export function balanceOrderLine(left: number, right: number): string {
  const big = left > right ? '左盘' : '右盘';
  return '「两边称得一样重我就买——现在' + big + '压得更低，你看着办。」';
}

/** 出一秤：差值落在档位区间内，两边都 ≥1 颗。 */
export function makeBalanceRound(
  rng: ReturnType<typeof makeRng>,
  level: number,
  idx = 0
): BalanceRound {
  const cfg = balanceConfig(level);
  const d = rng.int(cfg.minDeficit, cfg.maxDeficit);
  const heavier: 'left' | 'right' = rng.int(0, 1) === 0 ? 'left' : 'right';
  const hi = rng.int(d + 1, cfg.maxPerSide);
  const lo = hi - d;
  const left = heavier === 'left' ? hi : lo;
  const right = heavier === 'left' ? lo : hi;
  return {
    left,
    right,
    deficit: d,
    heavier,
    cap: d + 2,
    customer: CUSTOMERS[idx % CUSTOMERS.length],
    orderLine: balanceOrderLine(left, right),
  };
}

/** 一局的全部秤：同局不重复「同一对数字」，保证孩子不会连着看同一秤。 */
export function buildBalanceRun(seed: number, level: number): BalanceRound[] {
  const cfg = balanceConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  const out: BalanceRound[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < cfg.goal; i++) {
    let r = makeBalanceRound(rng, level, i);
    for (let tries = 0; tries < 30 && seen.has(r.left + '-' + r.right); tries++) {
      r = makeBalanceRound(rng, level, i);
    }
    seen.add(r.left + '-' + r.right);
    out.push(r);
  }
  return out;
}

/** 天平倾角（度）：左重为正、右重为负，差值越大越斜，封顶 ±18°。纯函数，可单测。 */
export function tiltDeg(left: number, right: number): number {
  const diff = left - right;
  const span = Math.max(left, right, 1);
  const t = Math.max(-1, Math.min(1, diff / span));
  return Math.round(t * 18);
}

/** 复盘用的题型标签：这一秤差几颗。 */
export function balanceTag(round: BalanceRound): string {
  return round.deficit <= 2 ? '差一两颗' : '差三颗以上';
}
