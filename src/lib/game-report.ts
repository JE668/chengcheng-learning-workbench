/**
 * 家长端「游戏乐园战绩」的纯聚合逻辑。
 *
 * 数据来自 game_runs 服务端台账（status='settled'，一局一行）。这里只做聚合与排序：
 * 不碰 DB、不碰 DOM、不读时钟 —— 今日/本周的边界由调用方以「本地日字符串」传进来，
 * 测试直接喂数组，同一天的数据在任何机器上聚合结果都一样。
 *
 * 为什么单独抽一层：同一份统计要同时被家长看板、后续周报和单元测试复用。
 * 聚合规则（今日怎么算、星级怎么给、并列怎么排）一旦分散在多处，
 * 很容易出现「看板显示 12 局、周报显示 11 局」这种对不上的账。
 */
import { games } from '@/lib/moko';
import { starsFor, type StarCount } from '@/lib/adventure-map';

/** 一局已结算游戏的最小事实集（由 repo 层从 game_runs 取回）。 */
export interface GameRunFact {
  gameId: string;
  level: number;
  score: number;
  /** 本地日 YYYY-MM-DD，来自 SQL 的 DATE(started_at, 'localtime') */
  day: string;
  /** 原始开始时间，仅用于「最近几局」的排序 */
  startedAt: string;
}

export interface GameReportRow {
  gameId: string;
  title: string;
  /** 窗口内累计局数 */
  plays: number;
  /** 窗口内最高分 */
  best: number;
  /** 玩到过的最高档位（1 起） */
  level: number;
  stars: StarCount;
  /** 最近一次玩的本地日 */
  lastDay: string;
}

export interface GameRecentEntry {
  gameId: string;
  title: string;
  score: number;
  level: number;
  day: string;
}

export interface GameReport {
  rows: GameReportRow[];
  totalPlays: number;
  gamesPlayed: number;
  todayPlays: number;
  weekPlays: number;
  /** 各游戏星级之和（每个游戏最多 3 星） */
  totalStars: number;
  recent: GameRecentEntry[];
}

/** 家长看板默认统计窗口（天）。与 repo 层 SQL 的窗口参数同源，改这里就够。 */
export const GAME_REPORT_WINDOW_DAYS = 30;

/** 「最近几局」默认条数 */
export const GAME_REPORT_RECENT_LIMIT = 5;

const TITLE_BY_ID = new Map(games.map((g) => [g.id, g.title]));

/**
 * 游戏 id → 展示名。
 * 找不到时退回 id 本身，而不是丢掉这条数据 —— 下架或改名的游戏，
 * 孩子当年确实玩过，战绩不该在看板上凭空消失。
 */
export function gameTitle(id: string): string {
  return TITLE_BY_ID.get(id) ?? id;
}

function normScore(v: number): number {
  const n = Math.trunc(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normLevel(v: number): number {
  const n = Math.trunc(v);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/**
 * 聚合战绩。
 *
 * opts.today / opts.weekStart 都是本地日 YYYY-MM-DD；weekStart 含当天（最近 7 天）。
 * facts 的顺序不影响结果（内部会自己排序）。
 */
export function buildGameReport(
  facts: readonly GameRunFact[],
  opts: { today: string; weekStart: string; recentLimit?: number }
): GameReport {
  const limit = Math.max(0, opts.recentLimit ?? GAME_REPORT_RECENT_LIMIT);
  const byGame = new Map<string, GameReportRow>();
  let todayPlays = 0;
  let weekPlays = 0;

  for (const f of facts) {
    const score = normScore(f.score);
    const level = normLevel(f.level);
    let row = byGame.get(f.gameId);
    if (!row) {
      row = {
        gameId: f.gameId,
        title: gameTitle(f.gameId),
        plays: 0,
        best: 0,
        level,
        stars: 0,
        lastDay: f.day,
      };
      byGame.set(f.gameId, row);
    }
    row.plays += 1;
    if (score > row.best) row.best = score;
    if (level > row.level) row.level = level;
    if (f.day > row.lastDay) row.lastDay = f.day;
    if (f.day === opts.today) todayPlays += 1;
    // 字符串比较对 YYYY-MM-DD 等价于日期比较；窗口右界用 today，未来数据不计入
    if (f.day >= opts.weekStart && f.day <= opts.today) weekPlays += 1;
  }

  // 星级口径复用冒险地图的 starsFor，保证「地图上几星」和「看板上几星」永远一致
  const rows: GameReportRow[] = [...byGame.values()].map((r) => ({
    ...r,
    stars: starsFor({ best: r.best, plays: r.plays, level: r.level }),
  }));
  rows.sort(
    (a, b) =>
      b.plays - a.plays || b.best - a.best || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0)
  );

  const recent = [...facts]
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0))
    .slice(0, limit)
    .map((f) => ({
      gameId: f.gameId,
      title: gameTitle(f.gameId),
      score: normScore(f.score),
      level: normLevel(f.level),
      day: f.day,
    }));

  return {
    rows,
    totalPlays: facts.length,
    gamesPlayed: rows.length,
    todayPlays,
    weekPlays,
    totalStars: rows.reduce((sum, r) => sum + r.stars, 0),
    recent,
  };
}
