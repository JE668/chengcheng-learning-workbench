/**
 * 数轴跳格子（number-hop）规则层。
 *
 * 一只青蛙站在数轴的 0 上，卡片上写着「往前跳几格」。孩子挑卡片一路跳到站牌数字上：
 * 正好落到站点才进下一站，跳过头就掉进河里（废一次跳数），卡片用过的就不能再用。
 *
 * 纯函数，不得引入 React / DOM / Math.random / Date：服务端要用同一个种子重放判分。
 */
import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

export interface HopLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 本档要跳几站 */
  goal: number;
  /** 每局能跳几次（跳过头就废一次） */
  hops: number;
  /** 单张卡片最大格数 */
  maxStep: number;
  /** 每站混进几张「跳不到站」的干扰卡 */
  decoys: number;
}

export const HOP_LEVELS: HopLevelConfig[] = [
  {
    name: '学徒',
    title: '跳格学徒',
    tag: '3 站 · 4 跳 · 单步 ≤5',
    goal: 3,
    hops: 4,
    maxStep: 5,
    decoys: 2,
  },
  {
    name: '巧匠',
    title: '跳格巧匠',
    tag: '4 站 · 4 跳 · 单步 ≤9',
    goal: 4,
    hops: 4,
    maxStep: 9,
    decoys: 3,
  },
  {
    name: '大师',
    title: '跳格大师',
    tag: '5 站 · 3 跳 · 单步 ≤12',
    goal: 5,
    hops: 3,
    maxStep: 12,
    decoys: 3,
  },
];

/** 每跳对一格的基础分 */
export const HOP_BASE_SCORE = 13;
/** 连对奖励（每连一次多给这么多） */
export const HOP_STREAK_BONUS = 2;
/** 一站一次没跳过头：完美奖励 */
export const HOP_PERFECT_BONUS = 8;
/** 全部到站：每剩一次跳数给这么多 */
export const HOP_WIN_HOP_BONUS = 10;

export function normalizeHopLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n) || n < 1) return 1;
  return (n > 3 ? 3 : n) as 1 | 2 | 3;
}

export interface HopRound {
  /** 这一站的站牌数字 */
  target: number;
  /** 手里的跳格卡（正确解 + 干扰卡，已洗牌） */
  cards: number[];
  /** 站牌上的提示（不直接给加法算式） */
  prompt: string;
}

/**
 * 按种子生成一整局（goal 站）。
 *
 * 造题思路：先把站牌数字拆成 2~3 张卡的和（保证一定有解、且跳数够），
 * 再从 1..maxStep 里挑几张「本局用不上」的干扰卡一起洗牌。
 */
export function buildHopRun(seed: number, level?: number, focus?: string): HopRound[] {
  const lv = normalizeHopLevel(level);
  const cfg = HOP_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const rounds: HopRound[] = [];
  const seen = new Set<number>();
  let guard = 0;
  while (rounds.length < cfg.goal && guard < 500) {
    guard += 1;
    const pieces = rng.int(2, Math.min(3, cfg.hops));
    const parts: number[] = [];
    for (let i = 0; i < pieces; i += 1) parts.push(rng.int(1, cfg.maxStep));
    const target = parts.reduce((a, b) => a + b, 0);
    if (seen.has(target)) continue;
    seen.add(target);
    // 第一张干扰卡一定「一踩就掉河里」（比站牌还大），其余从 1..maxStep 里挑用不上的。
    const decoys: number[] = [target + rng.int(1, cfg.maxStep)];
    let dguard = 0;
    while (decoys.length < cfg.decoys && dguard < 100) {
      dguard += 1;
      const v = rng.int(1, cfg.maxStep);
      if (parts.includes(v) || decoys.includes(v)) continue;
      decoys.push(v);
    }
    const cards = rng.shuffle(parts.concat(decoys));
    rounds.push({
      target,
      cards,
      prompt: '从 0 跳到 ' + target + '：卡片只能用一次，正好落到 ' + target + ' 才进下一站。',
    });
  }
  return focusFirst(rounds, focus ?? '', hopTag);
}

/** 复盘用题型标签：站牌数字落在哪个范围。 */
export function hopTag(round: { target: number }): string {
  const t = round.target;
  if (t <= 10) return '十以内';
  if (t <= 20) return '二十以内';
  return '更大的数';
}
