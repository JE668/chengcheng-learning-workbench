/**
 * 成长册（/growth）的纯逻辑：把「每个游戏的档位 / 局数 / 最高分 / 最近五次成绩」
 * 摊平成一张可以排序、可以按学科筛选、可以汇总的表。
 *
 * 这里不碰 localStorage、不碰 fetch：数据由页面用 loadMergedGameStats /
 * fetchServerProgress 取好再传进来，逻辑层只做合并与统计，因此可以纯函数测试。
 */
import type { GameStat } from '@/lib/adventure-map';

export interface GrowthGameMeta {
  id: string;
  title: string;
  mokoKey: string;
  subject: string;
}

export type GrowthTrend = 'up' | 'down' | 'flat' | 'none';

export interface GrowthRow {
  id: string;
  title: string;
  subject: string;
  mokoKey: string;
  /** 记忆的起始档位（1 起） */
  level: number;
  best: number;
  plays: number;
  /** 最近五次成绩，旧 → 新 */
  recent: number[];
  trend: GrowthTrend;
  /** 最后一次与上一次的差值；不足两次为 null */
  delta: number | null;
}

export const RECENT_LIMIT = 5;

/** 只看最后两次：涨了、跌了、持平；不足两次就是「还没可比」 */
export function trendOf(recent: number[]): { trend: GrowthTrend; delta: number | null } {
  const tail = recent.slice(-2);
  if (tail.length < 2) return { trend: 'none', delta: null };
  const delta = tail[1] - tail[0];
  return { trend: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat', delta };
}

/** 最近五次：多的截掉（保留最新 5 个），非数字、负数丢掉 */
export function normalizeRecent(list: unknown): number[] {
  if (!Array.isArray(list)) return [];
  const clean: number[] = [];
  for (const raw of list) {
    // 只认数字与数字字符串：Number(null)/Number('') 都是 0，会把空值变成一局「0 分」。
    if (typeof raw !== 'number' && typeof raw !== 'string') continue;
    if (raw === '') continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) continue;
    clean.push(Math.trunc(n));
  }
  return clean.slice(-RECENT_LIMIT);
}

/**
 * 摊平成表格行：玩过的排前面，再按局数、最高分、档位、标题依次降序/升序。
 * 排序刻意用「局数 → 最高分 → 标题」而不是最高分：成长册先讲「练得多不多」，再讲「打得好不好」。
 */
export function buildGrowthRows(
  games: GrowthGameMeta[],
  stats: Record<string, GameStat>,
  recent: Record<string, number[]>
): GrowthRow[] {
  const rows = games.map((g) => {
    const s = stats[g.id] ?? { best: 0, plays: 0, level: 1 };
    const list = normalizeRecent(recent[g.id]);
    const t = trendOf(list);
    return {
      id: g.id,
      title: g.title,
      subject: g.subject,
      mokoKey: g.mokoKey,
      level: Math.max(1, Math.trunc(Number(s.level) || 1)),
      best: Math.max(0, Math.trunc(Number(s.best) || 0)),
      plays: Math.max(0, Math.trunc(Number(s.plays) || 0)),
      recent: list,
      trend: t.trend,
      delta: t.delta,
    };
  });
  return rows.sort((a, b) => {
    const aPlayed = a.plays > 0 ? 1 : 0;
    const bPlayed = b.plays > 0 ? 1 : 0;
    if (aPlayed !== bPlayed) return bPlayed - aPlayed;
    if (a.plays !== b.plays) return b.plays - a.plays;
    if (a.best !== b.best) return b.best - a.best;
    if (a.level !== b.level) return b.level - a.level;
    return a.title.localeCompare(b.title, 'zh-Hans-CN');
  });
}

export interface GrowthSubjectLine {
  subject: string;
  played: number;
  total: number;
  plays: number;
}

export interface GrowthSummary {
  /** 玩过的游戏数 */
  played: number;
  /** 游戏总数 */
  total: number;
  /** 总局数 */
  plays: number;
  /** 各游戏最高分之和（不是总得分，只是「最好的一次」的合计） */
  bestSum: number;
  /** 玩过的游戏的最高分均值，没玩过为 0 */
  avgBest: number;
  subjects: GrowthSubjectLine[];
}

/** 学科顺序按行顺序（玩过的排前面）里第一次出现的顺序，玩过的学科自然排在前面 */
export function summarizeGrowth(rows: GrowthRow[]): GrowthSummary {
  const order: string[] = [];
  for (const r of rows) if (!order.includes(r.subject)) order.push(r.subject);
  const subjects = order.map((subject) => {
    const list = rows.filter((r) => r.subject === subject);
    return {
      subject,
      played: list.filter((r) => r.plays > 0).length,
      total: list.length,
      plays: list.reduce((n, r) => n + r.plays, 0),
    };
  });
  const playedRows = rows.filter((r) => r.plays > 0);
  const bestSum = playedRows.reduce((n, r) => n + r.best, 0);
  return {
    played: playedRows.length,
    total: rows.length,
    plays: rows.reduce((n, r) => n + r.plays, 0),
    bestSum,
    avgBest: playedRows.length ? Math.round(bestSum / playedRows.length) : 0,
    subjects,
  };
}

/** 筛选：学科（'all' 表示全部）+ 只看玩过的 */
export function filterGrowthRows(
  rows: GrowthRow[],
  subject: string,
  onlyPlayed: boolean
): GrowthRow[] {
  return rows.filter((r) => {
    if (onlyPlayed && r.plays <= 0) return false;
    if (subject !== 'all' && r.subject !== subject) return false;
    return true;
  });
}

/** 趋势文案（页面与测试共用，避免两处各写一套） */
export function trendLabel(row: GrowthRow): string {
  if (row.trend === 'none') return row.plays > 0 ? '第一次成绩' : '还没玩过';
  if (row.trend === 'up') return '比上次高 ' + row.delta + ' 分';
  if (row.trend === 'down') return '比上次低 ' + Math.abs(row.delta ?? 0) + ' 分';
  return '和上次一样';
}
