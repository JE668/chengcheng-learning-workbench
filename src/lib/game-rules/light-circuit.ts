/**
 * 电路开关（light-circuit）—— 规则层
 *
 * 一盏路灯由电池和若干组开关串起来：
 *  - 串联（series）：这一组的开关**都要合上**，电流才过得去；
 *  - 并联（parallel）：这一组**合上一个就够**，另有一条路。
 * 只有每一组都满足，灯才亮。每次拨一个开关耗 1 格电，拨对了灯会更接近亮。
 *
 * 造题不是随便摆：每盏灯都按「最少拨几下」反推初始状态，
 * 所以每局的电量预算（= 全部灯最少步数 + 余量）是固定的，不随种子变化。
 *
 * 纯函数：不碰 Math.random / Date / DOM，服务端可用同一种子重放。
 */

import { makeRng } from '@/lib/ga-engine';

type Rng = ReturnType<typeof makeRng>;

export type GroupKind = 'series' | 'parallel';

export interface CircuitGroup {
  kind: GroupKind;
  /** 这一组包含哪几个开关（下标） */
  switches: number[];
}

export interface CircuitPuzzle {
  id: string;
  groups: CircuitGroup[];
  /** 初始状态：true = 合上（通电），false = 断开 */
  initial: boolean[];
  /** 最少拨几下能点亮（由构造保证，等于 target） */
  target: number;
}

export interface CircuitRound {
  puzzle: CircuitPuzzle;
  prompt: string;
}

export interface CircuitLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要修好几盏灯 */
  goal: number;
  /** 总电量（全部灯最少步数之和 + 余量） */
  power: number;
  /** 每盏灯的电路结构 */
  groups: { kind: GroupKind; size: number }[];
  /** 每盏灯最少拨几下 */
  flips: number[];
}

export const CIRCUIT_LEVELS: CircuitLevelConfig[] = [
  {
    name: '学徒',
    title: '修灯学徒',
    tag: '3 盏灯 · 7 格电 · 2 组',
    goal: 3,
    power: 7,
    groups: [
      { kind: 'series', size: 2 },
      { kind: 'parallel', size: 2 },
    ],
    flips: [2, 1, 2],
  },
  {
    name: '巧匠',
    title: '修灯巧匠',
    tag: '4 盏灯 · 8 格电 · 3 组',
    goal: 4,
    power: 8,
    groups: [
      { kind: 'series', size: 2 },
      { kind: 'series', size: 2 },
      { kind: 'parallel', size: 2 },
    ],
    flips: [2, 1, 2, 2],
  },
  {
    name: '大师',
    title: '修灯大师',
    tag: '5 盏灯 · 8 格电 · 3 组混联',
    goal: 5,
    power: 8,
    groups: [
      { kind: 'series', size: 3 },
      { kind: 'parallel', size: 2 },
      { kind: 'parallel', size: 3 },
    ],
    flips: [2, 1, 2, 2, 1],
  },
];

export const CIRCUIT_BASE_SCORE = 14;
export const CIRCUIT_STREAK_BONUS = 2;
export const CIRCUIT_PERFECT_BONUS = 9;
export const CIRCUIT_WIN_POWER_BONUS = 11;

export const CIRCUIT_NOTES: Record<GroupKind, string> = {
  series: '串联：一个开关断开，整条电路就断了，所以这一组要全部合上。',
  parallel: '并联：这一组各走一条路，只要合上一个，电就过去了。',
};

export function normalizeCircuitLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return n as 1 | 2 | 3;
}

export function circuitConfig(level?: number): CircuitLevelConfig {
  return CIRCUIT_LEVELS[normalizeCircuitLevel(level) - 1];
}

export function switchCount(groups: readonly CircuitGroup[]): number {
  let max = 0;
  for (const g of groups) for (const i of g.switches) max = Math.max(max, i + 1);
  return max;
}

/** 每一组都满足，灯才亮 */
export function isLit(states: readonly boolean[], groups: readonly CircuitGroup[]): boolean {
  return groups.every((g) =>
    g.kind === 'series'
      ? g.switches.every((i) => states[i] === true)
      : g.switches.some((i) => states[i] === true)
  );
}

export function groupSatisfied(states: readonly boolean[], group: CircuitGroup): boolean {
  return group.kind === 'series'
    ? group.switches.every((i) => states[i] === true)
    : group.switches.some((i) => states[i] === true);
}

export function flipSwitch(states: readonly boolean[], idx: number): boolean[] {
  return states.map((v, i) => (i === idx ? !v : v));
}

/** 从当前状态出发，最少再拨几下能点亮（广搜，开关数 ≤ 8） */
export function distanceToLit(states: readonly boolean[], groups: readonly CircuitGroup[]): number {
  const n = states.length;
  const mask = (s: readonly boolean[]) => s.reduce((acc, v, i) => acc + (v ? 1 << i : 0), 0);
  const toStates = (m: number) => Array.from({ length: n }, (_, i) => (m & (1 << i)) !== 0);
  const start = mask(states);
  const seen = new Set<number>([start]);
  let frontier: number[] = [start];
  let d = 0;
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const m of frontier) {
      if (isLit(toStates(m), groups)) return d;
      for (let i = 0; i < n; i += 1) {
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

/** 造题用的小工具：把 k 步分摊到各组的容量里 */
function allocate(rng: Rng, caps: number[], k: number): number[] {
  const alloc = caps.map(() => 0);
  let left = k;
  let guard = 0;
  while (left > 0 && guard < 200) {
    guard += 1;
    const options: number[] = [];
    for (let i = 0; i < caps.length; i += 1) if (alloc[i] < caps[i]) options.push(i);
    if (options.length === 0) break;
    const pick = options[rng.int(0, options.length - 1)];
    alloc[pick] += 1;
    left -= 1;
  }
  return alloc;
}

function makePuzzle(rng: Rng, spec: CircuitLevelConfig, index: number, k: number): CircuitPuzzle {
  const groups: CircuitGroup[] = [];
  let cursor = 0;
  for (const g of spec.groups) {
    const switches: number[] = [];
    for (let i = 0; i < g.size; i += 1) switches.push(cursor + i);
    groups.push({ kind: g.kind, switches });
    cursor += g.size;
  }
  const caps = groups.map((g) => (g.kind === 'series' ? g.switches.length : 1));
  const alloc = allocate(
    rng,
    caps,
    Math.min(
      k,
      caps.reduce((a, b) => a + b, 0)
    )
  );
  const initial = new Array<boolean>(cursor).fill(true);
  groups.forEach((g, gi) => {
    const f = alloc[gi];
    if (f <= 0) return;
    if (g.kind === 'series') {
      const order = rng.shuffle(g.switches.slice());
      for (let i = 0; i < f && i < order.length; i += 1) initial[order[i]] = false;
    } else {
      // 并联组要全部断开才需要「合上一个」
      for (const i of g.switches) initial[i] = false;
    }
  });
  const target = distanceToLit(initial, groups);
  return { id: spec.name + '-' + (index + 1), groups, initial, target };
}

function describeGroups(spec: CircuitLevelConfig): string {
  const parts = spec.groups.map((g) =>
    g.kind === 'series' ? '串联的 ' + g.size + ' 个要全合上' : '并联的 ' + g.size + ' 个合一个就够'
  );
  return parts.join('，');
}

export function buildCircuitRun(seed: number, level?: number): CircuitRound[] {
  const lv = normalizeCircuitLevel(level);
  const spec = CIRCUIT_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  return spec.flips.map((k, i) => {
    const puzzle = makePuzzle(rng, spec, i, k);
    const prompt =
      '路灯 ' +
      (i + 1) +
      ' 灭了：' +
      describeGroups(spec) +
      '。最少拨 ' +
      puzzle.target +
      ' 下就能点亮。';
    return { puzzle, prompt };
  });
}
