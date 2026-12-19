import { makeRng } from '@/lib/ga-engine';

/**
 * 影子测量（shadow-measure）的规则层：纯函数、只看种子，不碰 DOM 与时间。
 *
 * 知识点：同一时刻太阳高度一样，所以「影长 : 物高」的比值处处相同。
 * 已知标杆的高和影长，量出大树的影长，就能按比例算出树高：
 *   标杆高 ÷ 标杆影长 = 树高 ÷ 树影长
 * 出题只用整数：树影 = 树高 × g、杆影 = 杆高 × g（g 是同一把尺子的倍数），
 * 孩子做的是「影长是几倍，高就是几倍」，而不是小数除法。
 */

export interface MeasureLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要量几棵树 */
  goal: number;
  /** 卷尺：放错一次收回一格，收完就收工 */
  tapes: number;
  /** 台面上摆几张数字卡 */
  options: number;
  /** 这一档允许的树高 / 杆高倍数 */
  ratios: number[];
}

export const MEASURE_LEVELS: MeasureLevelConfig[] = [
  {
    name: '学徒',
    title: '影子测量学徒',
    tag: '3 棵树 · 3 格卷尺 · 整倍',
    goal: 3,
    tapes: 3,
    options: 4,
    ratios: [2, 3],
  },
  {
    name: '巧匠',
    title: '影子测量巧匠',
    tag: '4 棵树 · 3 格卷尺 · 一倍半',
    goal: 4,
    tapes: 3,
    options: 4,
    ratios: [1.5, 2, 3],
  },
  {
    name: '大师',
    title: '影子测量大师',
    tag: '5 棵树 · 2 格卷尺 · 两倍半',
    goal: 5,
    tapes: 2,
    options: 5,
    ratios: [1.5, 2, 2.5, 3],
  },
];

export const MEASURE_BASE_SCORE = 13;
export const MEASURE_STREAK_BONUS = 2;
export const MEASURE_PERFECT_BONUS = 9;
export const MEASURE_WIN_TAPE_BONUS = 10;

/** 标杆高度（米）：都是整数，答案也就一定是整数或 .5 */
const POLE_HEIGHTS: readonly number[] = [1, 2, 3];

export function normalizeMeasureLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function measureConfig(level?: number): MeasureLevelConfig {
  return MEASURE_LEVELS[normalizeMeasureLevel(level) - 1];
}

export interface MeasureRound {
  /** 标杆高（米） */
  poleHeight: number;
  /** 标杆影长（米） */
  poleShadow: number;
  /** 大树影长（米） */
  treeShadow: number;
  /** 大树高（米）= 正确答案 */
  answer: number;
  /** 数字卡（含正确答案，洗过） */
  options: number[];
  prompt: string;
}

/** 把 1.5 这类半数写成「1.5 米」而不是「1.5000000001 米」 */
export function meterText(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** 同一时刻、同一把尺子的倍数 g：影子长度 = 高度 × g */
function buildOptions(
  rng: ReturnType<typeof makeRng>,
  answer: number,
  poleHeight: number,
  count: number
): number[] {
  const set = new Set<number>([answer]);
  const pool = [
    answer * 2,
    answer + poleHeight,
    answer - poleHeight,
    answer * 1.5,
    answer + 1,
    answer - 1,
    poleHeight * 2,
    poleHeight * 3,
    answer / 2,
  ];
  for (const v of rng.shuffle(pool)) {
    if (set.size >= count) break;
    const r = Math.round(v * 10) / 10;
    if (r > 0 && r !== answer && Number.isFinite(r)) set.add(r);
  }
  // 兜底：极端种子下仍凑不够，就用 answer±2 补齐（正数、不重复）
  let extra = 2;
  while (set.size < count) {
    const r = Math.round((answer + extra) * 10) / 10;
    if (r > 0 && !set.has(r)) set.add(r);
    extra = extra > 0 ? -extra : -extra + 2;
  }
  return rng.shuffle([...set]);
}

export function buildMeasureRun(seed: number, level?: number): MeasureRound[] {
  const lv = normalizeMeasureLevel(level);
  const cfg = MEASURE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const rounds: MeasureRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    // 杆高 × 倍数 = 树高。倍数是 1.5 / 2.5 时答案可能是半数（1 米杆 × 1.5 = 1.5 米），
    // 这也正是「影长比 = 物高比」的用处：答案允许带 .5，判据看的是比例而不是整数。
    const ratio = rng.pick(cfg.ratios);
    const poleHeight = rng.pick(POLE_HEIGHTS);
    const answer = Math.round(poleHeight * ratio * 10) / 10;
    // 尺子倍数 g：1 或 2，让影长在 1~9 米这种好量的范围里
    const g = rng.int(1, 2);
    const poleShadow = Math.round(poleHeight * g * 10) / 10;
    const treeShadow = Math.round(answer * g * 10) / 10;
    rounds.push({
      poleHeight,
      poleShadow,
      treeShadow,
      answer,
      options: buildOptions(rng, answer, poleHeight, cfg.options),
      prompt:
        '标杆高 ' +
        meterText(poleHeight) +
        ' 米、影子 ' +
        meterText(poleShadow) +
        ' 米；大树的影子 ' +
        meterText(treeShadow) +
        ' 米。大树有多高？',
    });
  }
  return rounds;
}
