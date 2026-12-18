/**
 * 🎮 游戏进度的「跨设备」纯函数层（服务端与客户端共用）。
 *
 * 上一版只把档位/最高分/局数搬上了服务端（game-stats-client.ts），还剩两项
 * 只活在 localStorage 里的记忆：
 *   · 和镇守萌可的默契值（moko-bond.ts）—— 换设备回到 Lv.1「初识伙伴」；
 *   · 结算页的「最近五次成绩」（ga-engine.ts）—— 换设备后复盘条是空的。
 *
 * 这两项都能由 game_runs 台账**派生**出来，不需要新表、不需要迁移：
 *   默契值 = 每局 bondXpForScore(score) 之和（按 mokoKey 归并，跨游戏累计）；
 *   最近五次 = 该游戏最近 5 条 settled 记录（旧→新）。
 *
 * 所以这里只放口径与合并规则：
 *   · 服务端只返回原始聚合，mokoKey 的映射（gameId → mokoKey）在这里做；
 *   · 合并一律「只增不减」——本机刚打完、服务端还没看到的那一局不能被抹掉。
 */
import { games, mokoChars } from '@/lib/moko';

export const RECENT_LIMIT = 5;

const MOKO_KEYS = new Set(Object.keys(mokoChars));

const GAME_TO_MOKO: Record<string, string> = {};
for (const g of games) GAME_TO_MOKO[g.id] = g.mokoKey;

/** 游戏 id → 镇守萌可 key；未知 id 返回 null（不认识的游戏不参与默契累计）。 */
export function mokoKeyForGame(gameId: string): string | null {
  return GAME_TO_MOKO[gameId] ?? null;
}

function intOr(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** 服务端 recent 字段的形状校验：只认已知游戏、只留数字、截到 RECENT_LIMIT（旧→新）。 */
export function normalizeRecentScores(
  raw: unknown,
  perGame: number = RECENT_LIMIT
): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  const cap = Math.max(1, Math.min(RECENT_LIMIT, perGame));
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(id in GAME_TO_MOKO) || !Array.isArray(value)) continue;
    const list = value
      .filter((n) => Number.isFinite(n))
      .map((n) => Math.round(Number(n)))
      .slice(-cap);
    if (list.length > 0) out[id] = list;
  }
  return out;
}

export interface BondRecord {
  xp: number;
  plays: number;
}

/** 服务端 bond 字段的形状校验：只认 mokoChars 里存在的 key。 */
export function normalizeBondXp(raw: unknown): Record<string, BondRecord> {
  const out: Record<string, BondRecord> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!MOKO_KEYS.has(key) || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    out[key] = { xp: Math.max(0, intOr(v.xp, 0)), plays: Math.max(0, intOr(v.plays, 0)) };
  }
  return out;
}

/** 台账按 game_id 的聚合（repo 的 getBondTotals）→ 按 mokoKey 累计。 */
export function bondTotalsToXp(
  rows: { gameId: string; xp: number; plays: number }[]
): Record<string, BondRecord> {
  const out: Record<string, BondRecord> = {};
  for (const row of rows) {
    const key = mokoKeyForGame(row.gameId);
    if (!key) continue;
    const prev = out[key] ?? { xp: 0, plays: 0 };
    out[key] = {
      xp: prev.xp + Math.max(0, intOr(row.xp, 0)),
      plays: prev.plays + Math.max(0, intOr(row.plays, 0)),
    };
  }
  return out;
}

/**
 * 本机列表 ⊕ 服务端列表。服务端看得更远（跨设备、跨设备清缓存），
 * 只有它比本机少时才用本机的 —— 那说明本机这一局还没被下一次拉取看到。
 */
export function mergeRecentScores(local: number[], server: number[]): number[] {
  const s = (server || []).filter((n) => Number.isFinite(n)).slice(-RECENT_LIMIT);
  const l = (local || []).filter((n) => Number.isFinite(n)).slice(-RECENT_LIMIT);
  return s.length >= l.length ? s : l;
}
