/**
 * 游戏进度的客户端读取层：localStorage（缓存）⊕ 服务端台账（真账）。
 *
 * 背景：档位 / 最高分 / 局数原先只存在 localStorage（见 game-difficulty.ts 的注释：
 * 「难度属于纯偏好，不影响跨设备进度」）。实际用下来这条判断是错的 ——
 * 冒险地图的星星与解锁**完全**由 best/plays/level 推出来，换设备就等于全部清零。
 * 现在服务端 game_runs 里本来就有每一局（判分后 settled），这里把它读回来当底账：
 *   首帧：先用 localStorage 渲染（SSR/断网/接口失败时与以前完全一致）
 *   读回：/api/games/stats 覆盖一次，逐字段取较大值（绝不因为服务端少记而倒退）
 *
 * 逐字段 max 而不是「服务端优先」：同一台设备上刚打完的那一局可能还没被下一次
 * 拉取看到，取 max 才不会出现星星闪一下变少。
 *
 * 同一份接口现在也带 recent（最近五次成绩）与 bond（默契值），
 * 两者都是「本机 ⊕ 台账」的只增不减合并，见 loadMergedRecentScores / loadMergedBondXp。
 */
import type { GameStat } from '@/lib/adventure-map';
import { games } from '@/lib/moko';
import { getGameStats, setGameLevel } from '@/lib/game-difficulty';
import { getRecentResults } from '@/lib/ga-engine';
import { getMokoBond, setMokoBondXp } from '@/lib/moko-bond';
import {
  mergeRecentScores,
  normalizeBondXp,
  normalizeRecentScores,
  type BondRecord,
} from '@/lib/game-progress';

export const GAME_STATS_ENDPOINT = '/api/games/stats';

const KNOWN_IDS = new Set(games.map((g) => g.id));

/** 接口的完整形状：三份记忆一起回来（一次请求，三个消费者各取所需）。 */
export interface GameProgressPayload {
  stats: Record<string, GameStat>;
  recent: Record<string, number[]>;
  bond: Record<string, BondRecord>;
}

function emptyPayload(): GameProgressPayload {
  return { stats: {}, recent: {}, bond: {} };
}

let cache: GameProgressPayload | null = null;
let inflight: Promise<GameProgressPayload> | null = null;

/** 读一遍每个游戏的本地统计（档位 / 局数 / 最佳分），只在客户端调用。 */
export function readLocalGameStats(): Record<string, GameStat> {
  const out: Record<string, GameStat> = {};
  for (const g of games) {
    const s = getGameStats(g.id);
    out[g.id] = { best: s.best, plays: s.plays, level: s.level };
  }
  return out;
}

function num(v: unknown, min: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= min ? Math.trunc(n) : min;
}

/**
 * 服务端返回的形状校验：只认 games 里存在的 id，字段非数字一律归零。
 * 接口挂掉、被中间层塞了 HTML、字段改名 —— 都退化成空表，页面继续用本地数据。
 */
export function normalizeServerStats(raw: unknown): Record<string, GameStat> {
  const out: Record<string, GameStat> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!KNOWN_IDS.has(id) || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    out[id] = {
      best: num(v.best, 0),
      plays: num(v.plays, 0),
      level: Math.max(1, num(v.level, 1)),
    };
  }
  return out;
}

/** 整份接口响应的形状校验（stats + recent + bond）。 */
export function normalizeServerProgress(raw: unknown): GameProgressPayload {
  if (!raw || typeof raw !== 'object') return emptyPayload();
  const o = raw as Record<string, unknown>;
  return {
    stats: normalizeServerStats(o.stats),
    recent: normalizeRecentScores(o.recent),
    bond: normalizeBondXp(o.bond),
  };
}

/** 多份统计按 id 取并集，逐字段取较大值。 */
export function mergeGameStats(...sources: Record<string, GameStat>[]): Record<string, GameStat> {
  const out: Record<string, GameStat> = {};
  for (const src of sources) {
    for (const [id, s] of Object.entries(src)) {
      const prev = out[id];
      out[id] = prev
        ? {
            best: Math.max(prev.best, s.best),
            plays: Math.max(prev.plays, s.plays),
            level: Math.max(prev.level, s.level),
          }
        : { best: s.best, plays: s.plays, level: s.level };
    }
  }
  return out;
}

/** 拉一次服务端进度（同一页面生命周期内复用结果；并发调用共享同一个 Promise）。 */
export function fetchServerProgress(): Promise<GameProgressPayload> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  let req: Promise<Response> | undefined;
  try {
    req = fetch(GAME_STATS_ENDPOINT);
  } catch {
    // 没有 fetch 的环境（服务端渲染的极简运行时）就当没有服务端底账，页面继续用本地数据。
    return Promise.resolve(emptyPayload());
  }
  // Promise.resolve：有的测试/中间层把 fetch 替身写成同步返回 undefined，
  // 直接 .then 会在页面里抛 UnhandledRejection，等于把统计层变成隐患。
  inflight = Promise.resolve(req)
    .then((r) => (r && r.ok ? r.json() : null))
    .then((j: unknown) => normalizeServerProgress(j))
    .catch(() => emptyPayload())
    .then((payload) => {
      cache = payload;
      inflight = null;
      return payload;
    });
  return inflight;
}

/** 只要统计部分（冒险地图 / 结算页的历史最高分）。 */
export function fetchServerGameStats(): Promise<Record<string, GameStat>> {
  return fetchServerProgress().then((p) => p.stats);
}

/** 一局打完 / 换孩子后作废缓存，下次读取重新拉服务端。 */
export function invalidateGameStatsCache() {
  cache = null;
  inflight = null;
}

/**
 * 本地 ⊕ 服务端。顺带把服务端更高的档位写回 localStorage：
 * 「上次玩到第几档」是 game-difficulty 的既有行为（下一局默认从这档开始），
 * 不写回的话换设备后星星是对的、开局却仍从 1 档起步。
 */
export async function loadMergedGameStats(): Promise<Record<string, GameStat>> {
  const server = await fetchServerGameStats();
  const local = readLocalGameStats();
  for (const [id, s] of Object.entries(server)) {
    const mine = local[id];
    if (mine && s.level > mine.level) setGameLevel(id, s.level);
  }
  return mergeGameStats(local, server);
}

/** 结算页「最近五次成绩」：本机列表 ⊕ 台账最近 5 局（旧→新）。 */
export async function loadMergedRecentScores(gameId: string): Promise<number[]> {
  const local = getRecentResults(gameId);
  const server = await fetchServerProgress().catch(() => emptyPayload());
  return mergeRecentScores(local, server.recent[gameId] ?? []);
}

/** 与镇守萌可的默契值：本机 ⊕ 台账（按 mokoKey 跨游戏累计），更高的那个写回 localStorage。 */
export async function loadMergedBondXp(mokoKey: string): Promise<number> {
  const local = getMokoBond(mokoKey).xp;
  const server = await fetchServerProgress().catch(() => emptyPayload());
  const merged = Math.max(local, server.bond[mokoKey]?.xp ?? 0);
  return merged > local ? setMokoBondXp(mokoKey, merged) : local;
}
