// 乐园目录的纯函数：学科计数、筛选、最近玩过。
// 不读 localStorage、不碰 DOM —— 组件负责取数据，这里只算，方便单测。

export interface CatalogGame {
  id: string;
  title: string;
  subject: string;
  difficulty: string;
  desc: string;
  img: string;
}

/** 学科顺序与成长册（game-weekly 的 SUBJECT_ORDER）保持一致，「全部」永远排第一 */
export const CATALOG_SUBJECTS = ['全部', '语文', '数学', '英语', '科学', '专注'] as const;

/** 每个学科有多少个游戏；「全部」= 总数。没见过的学科也计数，不丢游戏 */
export function subjectCounts(games: readonly CatalogGame[]): Record<string, number> {
  const out: Record<string, number> = { 全部: games.length };
  for (const s of CATALOG_SUBJECTS) {
    if (s !== '全部') out[s] = 0;
  }
  for (const g of games) out[g.subject] = (out[g.subject] ?? 0) + 1;
  return out;
}

export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

/**
 * 按学科 + 关键词筛选。关键词同时匹配 标题 / 玩法简介 / 难度 / 学科 / id，
 * 去首尾空格、忽略大小写；空关键词只按学科筛。
 */
export function filterCatalog(
  games: readonly CatalogGame[],
  subject: string,
  query: string
): CatalogGame[] {
  const q = normalizeQuery(query);
  return games.filter((g) => {
    if (subject !== '全部' && g.subject !== subject) return false;
    if (!q) return true;
    return [g.title, g.desc, g.difficulty, g.subject, g.id].some((field) =>
      field.toLowerCase().includes(q)
    );
  });
}

export interface CatalogRun {
  gameId: string;
  correct: number;
  total: number;
  score: number;
  at: number;
}

export interface RecentPlay extends CatalogRun {
  game: CatalogGame;
}

/**
 * 从闯关流水（旧 → 新）倒着取「最近玩过的各一个」，同一游戏只留最新一条，
 * 认不出的 id（比如 story-capture 故事答题）直接跳过。最多 limit 条。
 */
export function recentPlayed(
  entries: readonly CatalogRun[],
  games: readonly CatalogGame[],
  limit = 4
): RecentPlay[] {
  if (limit <= 0) return [];
  const byId = new Map(games.map((g) => [g.id, g]));
  const seen = new Set<string>();
  const out: RecentPlay[] = [];
  for (let i = entries.length - 1; i >= 0 && out.length < limit; i -= 1) {
    const e = entries[i];
    if (!e || seen.has(e.gameId)) continue;
    const game = byId.get(e.gameId);
    if (!game) continue;
    seen.add(e.gameId);
    out.push({ ...e, game });
  }
  return out;
}
