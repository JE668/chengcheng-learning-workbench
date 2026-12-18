import { makeRng } from '@/lib/ga-engine';

/**
 * 十进制装桶厂（production-chain）纯规则层。
 *
 * 每一单是一个目标数：厂里有四条传送带，分别往「个 / 十 / 百 / 千」四个桶送货，
 * 送一次 = 桶里多 1 个该位值的货（个位 +1、十位 +10、百位 +100、千位 +1000）。
 * 桶最多装 9 个，凑到正好等于目标数这一单才算装完；
 * 送多了会溢缸、桶满了会卡带 —— 都少一次「工头提醒」。
 *
 * 全部是纯函数：只依赖 seed 与档位，不读时间、不碰 DOM。
 */

/** 位值：0 个位、1 十位、2 百位、3 千位。 */
export const CHAIN_PLACES = [0, 1, 2, 3] as const;
export type ChainPlace = (typeof CHAIN_PLACES)[number];

export const CHAIN_PLACE_NAMES = ['个位', '十位', '百位', '千位'] as const;
export const CHAIN_PLACE_EMOJI = ['🔹', '🔶', '🟪', '🟫'] as const;

/** 位值倍数：个 1、十 10、百 100、千 1000。 */
export function chainValue(place: number): number {
  return place === 0 ? 1 : place === 1 ? 10 : place === 2 ? 100 : 1000;
}

/** 每个桶的容量：装满 10 个就要进位，所以最多只装 9 个。 */
export const CHAIN_BUCKET_CAP = 9;

export interface ChainLevel {
  name: string;
  title: string;
  tag: string;
  goal: number;
  misses: number;
  min: number;
  max: number;
}

export const CHAIN_LEVELS: ChainLevel[] = [
  {
    name: '学徒',
    title: '街角装桶厂',
    tag: '2 位小订单 · 8 单',
    goal: 8,
    misses: 3,
    min: 12,
    max: 99,
  },
  {
    name: '伙计',
    title: '码头装桶厂',
    tag: '3 位订单 · 10 单',
    goal: 10,
    misses: 3,
    min: 120,
    max: 999,
  },
  {
    name: '店长',
    title: '总厂调度室',
    tag: '4 位订单 · 12 单',
    goal: 12,
    misses: 2,
    min: 1200,
    max: 9999,
  },
];

export const CHAIN_BASE_SCORE = 12;
export const CHAIN_STREAK_BONUS = 2;
export const CHAIN_PERFECT_BONUS = 6;
export const CHAIN_WIN_MISS_BONUS = 10;
export const MAX_CHAIN_ACTIONS = 450;

export function normalizeChainLevel(level?: number | null): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function chainConfig(level?: number | null): ChainLevel {
  return CHAIN_LEVELS[normalizeChainLevel(level) - 1];
}

/** 拆位：[个, 十, 百, 千] 各位上的数字（不足四位补 0）。 */
export function chainDigits(n: number): number[] {
  const v = Math.max(0, Math.floor(n));
  return [v % 10, Math.floor(v / 10) % 10, Math.floor(v / 100) % 10, Math.floor(v / 1000) % 10];
}

/** 最优送料次数：就是各位数字之和（每位送这么多次，正好装满）。 */
export function chainNeed(n: number): number {
  return chainDigits(n).reduce((a, b) => a + b, 0);
}

export interface ChainRound {
  id: number;
  target: number;
  digits: number[];
  need: number;
  orderLine: string;
}

export function chainOrderLine(index: number, target: number): string {
  return '第 ' + (index + 1) + ' 单：客人要 ' + target + ' 桶货，用对位值的传送带，正好装够。';
}

/** 造一单：目标数按档位区间取，避开「各位全是 0」的退化解。 */
function makeRound(
  rng: ReturnType<typeof makeRng>,
  level: number,
  index: number,
  seen: Set<number>
): ChainRound {
  const cfg = chainConfig(level);
  let target = cfg.min;
  for (let i = 0; i < 40; i += 1) {
    const pick = rng.int(cfg.min, cfg.max);
    if (pick > 0 && chainNeed(pick) > 0 && !seen.has(pick)) {
      target = pick;
      break;
    }
  }
  seen.add(target);
  return {
    id: index + 1,
    target,
    digits: chainDigits(target),
    need: chainNeed(target),
    orderLine: chainOrderLine(index, target),
  };
}

export function buildChainRun(seed: number, level?: number | null): ChainRound[] {
  const lv = normalizeChainLevel(level);
  const cfg = chainConfig(lv);
  const rng = makeRng(seed >>> 0 || 1);
  const seen = new Set<number>();
  const rounds: ChainRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    rounds.push(makeRound(rng, lv, i, seen));
  }
  return rounds;
}
