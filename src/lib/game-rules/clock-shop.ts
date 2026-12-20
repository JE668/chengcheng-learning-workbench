/**
 * clock-shop「钟表维修铺」的纯规则层（客户端组件与服务端重放校验共用）。
 *
 * 知识点：人教版一年级上册《认识钟表》——整时、半时，以及「几时几分」时针的位置。
 * 玩法骨架参考 Game-Anything 的修理/装配类：顾客拿来一块停摆的钟，报出时间，
 * 玩家把时针分针拨到位再交付。判定的是两根指针的**角度**，不是选择题。
 *
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 0..59 的中文读法（二十 / 四十五 / 七）。 */
export function cnNumber(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v < 10) return DIGITS[v];
  if (v === 10) return '十';
  if (v < 20) return '十' + DIGITS[v % 10];
  const tens = Math.floor(v / 10);
  const ones = v % 10;
  return DIGITS[tens] + '十' + (ones > 0 ? DIGITS[ones] : '');
}

/** 12 → 「十二点」；3 点半 → 「三点半」；3 点 45 分 → 「三点三刻」。 */
export function spokenTime(hour: number, minute: number): string {
  const h = ((Math.floor(hour) % 12) + 12) % 12;
  const name = h === 0 ? '十二' : DIGITS[h];
  if (minute === 0) return name + '点';
  if (minute === 30) return name + '点半';
  if (minute === 15) return name + '点一刻';
  if (minute === 45) return name + '点三刻';
  return name + '点' + cnNumber(minute) + '分';
}

export interface ClockLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要修几块钟 */
  goal: number;
  /** 几颗「修好」，错一次掉一颗，掉光即关店 */
  hearts: number;
  /** 允许出现的分钟 */
  minutes: number[];
  /** 指针角度容差（度） */
  tolerance: number;
}

export const CLOCK_LEVELS: ClockLevelConfig[] = [
  {
    name: '学徒',
    title: '学徒修表',
    tag: '3 块钟 · 4 颗修好 · 整点与半点',
    goal: 3,
    hearts: 4,
    minutes: [0, 30],
    tolerance: 6,
  },
  {
    name: '伙计',
    title: '伙计当班',
    tag: '4 块钟 · 4 颗修好 · 加一刻三刻',
    goal: 4,
    hearts: 4,
    minutes: [0, 15, 30, 45],
    tolerance: 5,
  },
  {
    name: '店长',
    title: '店长坐堂',
    tag: '5 块钟 · 3 颗修好 · 五分钟一格',
    goal: 5,
    hearts: 3,
    minutes: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55],
    tolerance: 4,
  },
];

export const CLOCK_BASE_SCORE = 12;
export const CLOCK_CLEAN_BONUS = 6;
export const CLOCK_BONUS_PER_STREAK = 3;
export const CLOCK_WIN_HEART_BONUS = 10;

const CUSTOMERS = ['👵', '👦', '👩', '🧑‍🔧', '👴', '🧒', '🐻', '🐰'];

export interface ClockRound {
  /** 1..12 */
  hour: number;
  /** 0..55，5 分钟一格 */
  minute: number;
  /** 「三点半」 */
  spoken: string;
  /** 顾客说的话 */
  orderLine: string;
  customerEmoji: string;
  /** 时针应有的角度（度，0 点朝上顺时针） */
  expectedHourDeg: number;
  /** 分针应有的角度（度） */
  expectedMinuteDeg: number;
  /** 这一块钟的角度容差 */
  tolerance: number;
}

/** 时针角度：整点 30°，每分钟再走 0.5°（3 点半 = 105°）。 */
export function hourHandDeg(hour: number, minute: number): number {
  return ((((Math.floor(hour) % 12) * 30 + minute * 0.5) % 360) + 360) % 360;
}

/** 分针角度：每分钟 6°。 */
export function minuteHandDeg(minute: number): number {
  return (((minute * 6) % 360) + 360) % 360;
}

/** 两个角度的最短夹角（0..180）。 */
export function angleGap(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

export function normalizeClockLevel(level: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n)) return 1;
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

/**
 * 按种子生成一局的报修单。同一 seed 永远出同一批时刻（可复盘、可服务端重放）。
 * 同一局内每个钟点只出现一次，避免连着两块都是三点半。
 */
export function buildClockRun(seed: number, level: number, focus?: string): ClockRound[] {
  const lv = normalizeClockLevel(level);
  const cfg = CLOCK_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool: { hour: number; minute: number }[] = [];
  for (let h = 1; h <= 12; h++) {
    for (const m of cfg.minutes) pool.push({ hour: h, minute: m });
  }
  const shuffled = rng.shuffle(pool.slice());
  const picked: { hour: number; minute: number }[] = [];
  const usedHours = new Set<number>();
  for (const item of shuffled) {
    if (picked.length >= cfg.goal) break;
    if (usedHours.has(item.hour)) continue;
    usedHours.add(item.hour);
    picked.push(item);
  }
  const rounds: ClockRound[] = picked.map((p) => ({
    hour: p.hour,
    minute: p.minute,
    spoken: spokenTime(p.hour, p.minute),
    orderLine: '我的钟停在' + spokenTime(p.hour, p.minute) + '，麻烦帮我调好！',
    customerEmoji: CUSTOMERS[rng.int(0, CUSTOMERS.length - 1)],
    expectedHourDeg: hourHandDeg(p.hour, p.minute),
    expectedMinuteDeg: minuteHandDeg(p.minute),
    tolerance: cfg.tolerance,
  }));
  return focusFirst(rounds, focus ?? '', clockTag);
}

/** 复盘用的题型标签：整点 / 半点 / 几时几分。 */
export function clockTag(round: ClockRound): string {
  if (round.minute === 0) return '整点';
  if (round.minute === 30) return '半点';
  return '几时几分';
}
