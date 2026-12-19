/**
 * 磁铁相吸相斥（magnet-poles）—— 规则层
 *
 * 一排磁铁，每块都有 N / S 两端。相邻两块之间贴着一张关系牌：
 *  - 相吸（attract）：右边那块要转成和左边「同极朝右」，两块才会吸住；
 *  - 相斥（repel）：要转成「异极朝右」，才会互相推开。
 * 第一块被台座锁死（locked），所以整排只有唯一一种摆法，翻对了才算过。
 * 每翻一下耗 1 格磁力；翻错方向的那一下白费（磁铁弹回原位）。
 *
 * 纯函数：不碰 Math.random / Date / DOM，服务端可用同一种子重放。
 */

import { makeRng } from '@/lib/ga-engine';

type Rng = ReturnType<typeof makeRng>;

/** 相邻两块的关系：相吸 / 相斥 */
export type LinkKind = 'attract' | 'repel';

/** 一块磁铁的朝向：+1 = 右端是 N，-1 = 右端是 S */
export type Polarity = 1 | -1;

export interface MagnetPuzzle {
  id: string;
  /** 每块磁铁当前的朝向（+1 / -1），下标即位置 */
  initial: number[];
  /** 位置下标里被台座锁死、不能翻的（固定是第 0 块） */
  locked: number[];
  /** 相邻关系牌，长度 = 磁铁数 - 1 */
  links: LinkKind[];
  /** 最少翻几下能全部对上（由构造保证） */
  target: number;
}

export interface MagnetRound {
  puzzle: MagnetPuzzle;
  prompt: string;
}

export interface MagnetLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要摆好几排 */
  goal: number;
  /** 总磁力（每翻一下耗 1 格） */
  power: number;
  /** 每排磁铁数 */
  size: number;
  /** 每排最少翻几下 */
  flips: number[];
}

export const MAGNET_LEVELS: MagnetLevelConfig[] = [
  {
    name: '学徒',
    title: '吸铁学徒',
    tag: '3 排磁铁 · 7 格磁力 · 3 块一排',
    goal: 3,
    power: 7,
    size: 3,
    flips: [1, 1, 2],
  },
  {
    name: '巧匠',
    title: '吸铁巧匠',
    tag: '4 排磁铁 · 8 格磁力 · 4 块一排',
    goal: 4,
    power: 8,
    size: 4,
    flips: [1, 2, 1, 2],
  },
  {
    name: '大师',
    title: '吸铁大师',
    tag: '5 排磁铁 · 9 格磁力 · 5 块一排',
    goal: 5,
    power: 9,
    size: 5,
    flips: [2, 1, 2, 1, 2],
  },
];

export const MAGNET_BASE_SCORE = 13;
export const MAGNET_STREAK_BONUS = 2;
export const MAGNET_PERFECT_BONUS = 8;
export const MAGNET_WIN_POWER_BONUS = 10;

export const LINK_LABEL: Record<LinkKind, string> = {
  attract: '相吸',
  repel: '相斥',
};

export const LINK_NOTE: Record<LinkKind, string> = {
  attract: '相吸：两块磁铁要「同极朝右」，N 对 S 才会贴在一起。',
  repel: '相斥：两块磁铁要「异极朝右」，N 对 N 才会把对方推开。',
};

export function normalizeMagnetLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return n as 1 | 2 | 3;
}

export function magnetConfig(level?: number): MagnetLevelConfig {
  return MAGNET_LEVELS[normalizeMagnetLevel(level) - 1];
}

/** 这一对有没有吸住 / 推开：同极朝右就相吸，异极朝右就相斥 */
export function linkOk(left: number, right: number, kind: LinkKind): boolean {
  const same = Math.sign(left) === Math.sign(right);
  return kind === 'attract' ? same : !same;
}

/** 整排是否全部对上 */
export function allLinked(state: readonly number[], links: readonly LinkKind[]): boolean {
  for (let i = 0; i < links.length; i += 1) {
    if (!linkOk(state[i] ?? 0, state[i + 1] ?? 0, links[i])) return false;
  }
  return true;
}

export function flipMagnet(state: readonly number[], idx: number): number[] {
  return state.map((v, i) => (i === idx ? -v : v));
}

/**
 * 从当前状态出发，最少还要翻几下（广搜，磁铁数 ≤ 6）。
 * 翻回原位也算一步，所以这个数就是孩子真正要花的磁力。
 */
export function distanceToLinked(
  state: readonly number[],
  links: readonly LinkKind[],
  locked: readonly number[] = []
): number {
  const n = state.length;
  const lock = new Set(locked);
  const mask = (s: readonly number[]) => s.reduce((acc, v, i) => acc + (v > 0 ? 1 << i : 0), 0);
  const toStates = (m: number) =>
    Array.from({ length: n }, (_, i) => ((m & (1 << i)) !== 0 ? 1 : -1));
  const start = mask(state);
  const seen = new Set<number>([start]);
  let frontier: number[] = [start];
  let d = 0;
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const m of frontier) {
      if (allLinked(toStates(m), links)) return d;
      for (let i = 0; i < n; i += 1) {
        if (lock.has(i)) continue;
        const m2 = m ^ (1 << i);
        if (!seen.has(m2)) {
          seen.add(m2);
          next.push(m2);
        }
      }
    }
    frontier = next;
    d += 1;
  }
  return 0;
}

function describeLink(kind: LinkKind): string {
  return kind === 'attract' ? '吸住' : '推开';
}

/** 造题：先定答案（第一块朝右是 N），再按关系牌倒推出整排朝向 */
function makePuzzle(rng: Rng, spec: MagnetLevelConfig, index: number, k: number): MagnetPuzzle {
  const size = spec.size;
  const links: LinkKind[] = [];
  const solution: number[] = [1];
  for (let i = 1; i < size; i += 1) {
    const kind: LinkKind = rng.chance(0.5) ? 'attract' : 'repel';
    links.push(kind);
    solution.push(kind === 'attract' ? solution[i - 1] : -solution[i - 1]);
  }
  // 第一块锁死，其余按目标步数随机翻乱
  const free: number[] = [];
  for (let i = 1; i < size; i += 1) free.push(i);
  const order = rng.shuffle(free);
  const initial = solution.slice();
  const flips = Math.min(k, size - 1);
  for (let i = 0; i < flips; i += 1) {
    const at = order[i];
    if (at === undefined) break;
    initial[at] = -initial[at];
  }
  const locked = [0];
  const target = distanceToLinked(initial, links, locked);
  return { id: spec.name + '-' + (index + 1), initial, locked, links, target };
}

export function buildMagnetRun(seed: number, level?: number): MagnetRound[] {
  const cfg = magnetConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  const rounds: MagnetRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    const puzzle = makePuzzle(rng, cfg, i, cfg.flips[i] ?? 1);
    const order = puzzle.links.map((k) => describeLink(k)).join('、');
    const prompt =
      '第 ' +
      (i + 1) +
      ' 排：从左往右 ' +
      puzzle.links.length +
      ' 块关系牌依次是「' +
      order +
      '」。最少翻 ' +
      puzzle.target +
      ' 下。';
    rounds.push({ puzzle, prompt });
  }
  return rounds;
}
