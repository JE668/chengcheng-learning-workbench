import { makeRng } from '@/lib/ga-engine';

/**
 * 小数装桶厂（decimal-chain）纯规则层 —— 十进制装桶厂的姊妹作。
 *
 * 每一单是一个小数：厂里四条传送带分别往「个位 / 十分位 / 百分位 / 千分位」四个桶送货，
 * 送一次 = 桶里多 1 个该位值的货（个位 +1、十分位 +0.1、百分位 +0.01、千分位 +0.001）。
 * 桶最多装 9 个，凑到正好等于订单上的小数这一单才算装完；
 * 送多了溢缸、桶满了卡带 —— 都少一次「工头提醒」。
 *
 * 内部一律用「毫」（1 单位 = 0.001）的整数做运算，避免 0.1 + 0.2 这类浮点误差；
 * 对外展示时才用 formatMilli 转成小数串。
 *
 * 全部是纯函数：只依赖 seed 与档位，不读时间、不碰 DOM。
 */

/** 位值：0 千分位、1 百分位、2 十分位、3 个位（由小到大）。 */
export const DEC_PLACES = [0, 1, 2, 3] as const;
export type DecPlace = (typeof DEC_PLACES)[number];

export const DEC_PLACE_NAMES = ['千分位', '百分位', '十分位', '个位'] as const;
export const DEC_PLACE_EMOJI = ['🔹', '🔶', '🟪', '🟫'] as const;
/** 每个桶上写的小数：0.001 / 0.01 / 0.1 / 1。 */
export const DEC_PLACE_LABELS = ['0.001', '0.01', '0.1', '1'] as const;

/** 位值（以「毫」为单位）：千分位 1、百分位 10、十分位 100、个位 1000。 */
export function decValue(place: number): number {
  return place === 0 ? 1 : place === 1 ? 10 : place === 2 ? 100 : 1000;
}

/** 每个桶的容量：装满 10 个就要进位，所以最多只装 9 个。 */
export const DEC_BUCKET_CAP = 9;

export interface DecLevel {
  name: string;
  title: string;
  tag: string;
  goal: number;
  misses: number;
  min: number;
  max: number;
  /** 订单最小单位（毫）：学徒 10 = 两位小数，伙计/店长 1 = 三位小数。 */
  unit: number;
}

export const DEC_LEVELS: DecLevel[] = [
  {
    name: '学徒',
    title: '街角小桶厂',
    tag: '两位小数 · 8 单',
    goal: 8,
    misses: 3,
    min: 10,
    max: 990,
    unit: 10,
  },
  {
    name: '伙计',
    title: '码头小桶厂',
    tag: '三位小数 · 10 单',
    goal: 10,
    misses: 3,
    min: 100,
    max: 999,
    unit: 1,
  },
  {
    name: '店长',
    title: '总厂小数线',
    tag: '带整数部分 · 12 单',
    goal: 12,
    misses: 2,
    min: 1000,
    max: 9999,
    unit: 1,
  },
];

export const DEC_BASE_SCORE = 12;
export const DEC_STREAK_BONUS = 2;
export const DEC_PERFECT_BONUS = 6;
export const DEC_WIN_MISS_BONUS = 10;
export const MAX_DEC_ACTIONS = 450;

export function normalizeDecLevel(level?: number | null): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function decConfig(level?: number | null): DecLevel {
  return DEC_LEVELS[normalizeDecLevel(level) - 1];
}

/** 拆位：[千分位, 百分位, 十分位, 个位] 上的数字（不足补 0）。 */
export function decDigits(milli: number): number[] {
  const v = Math.max(0, Math.floor(milli));
  return [v % 10, Math.floor(v / 10) % 10, Math.floor(v / 100) % 10, Math.floor(v / 1000) % 10];
}

/** 最优送料次数：就是各位数字之和。 */
export function decNeed(milli: number): number {
  return decDigits(milli).reduce((a, b) => a + b, 0);
}

/** 毫 → 小数串：3450 → '3.45'，50 → '0.05'，5 → '0.005'。 */
export function formatMilli(milli: number): string {
  const v = Math.max(0, Math.floor(milli));
  const int = Math.floor(v / 1000);
  const frac = String(v % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return frac ? int + '.' + frac : String(int);
}

export interface DecRound {
  id: number;
  /** 订单目标，单位是毫（1 = 0.001）。 */
  milli: number;
  /** 展示用的小数串。 */
  text: string;
  digits: number[];
  need: number;
  orderLine: string;
}

export function decOrderLine(index: number, milli: number): string {
  return (
    '第 ' +
    (index + 1) +
    ' 单：客人要 ' +
    formatMilli(milli) +
    ' 桶货，用对位值的传送带，正好装够。'
  );
}

function makeRound(
  rng: ReturnType<typeof makeRng>,
  level: number,
  index: number,
  seen: Set<number>
): DecRound {
  const cfg = decConfig(level);
  let milli = cfg.min;
  for (let i = 0; i < 40; i += 1) {
    const raw = rng.int(cfg.min, cfg.max);
    const pick = Math.round(raw / cfg.unit) * cfg.unit;
    if (pick >= cfg.min && pick <= cfg.max && decNeed(pick) > 0 && !seen.has(pick)) {
      milli = pick;
      break;
    }
  }
  seen.add(milli);
  return {
    id: index + 1,
    milli,
    text: formatMilli(milli),
    digits: decDigits(milli),
    need: decNeed(milli),
    orderLine: decOrderLine(index, milli),
  };
}

export function buildDecimalRun(seed: number, level?: number | null): DecRound[] {
  const lv = normalizeDecLevel(level);
  const cfg = decConfig(lv);
  const rng = makeRng(seed >>> 0 || 1);
  const seen = new Set<number>();
  const rounds: DecRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    rounds.push(makeRound(rng, lv, i, seen));
  }
  return rounds;
}
