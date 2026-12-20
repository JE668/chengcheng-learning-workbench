// 📌 这周到底哪几类题型最该练 —— 把每局复盘的「常错题型」攒成 7 天流水。
//
// 为什么单开一张表：`cc:gaRecap:v1:<gameId>` 只留最近一局（会被下一局覆盖），
// 而成长册要看的是「这一周」的分布；所以每局结算时把错题按 (游戏, 题型) 落一条流水，
// 读取时按 7 天窗口求和、取前几名。整表上限 300 条，超了从最老的开始丢。

import type { RecapAnswer } from './game-recap';

export interface TagMiss {
  gameId: string;
  tag: string;
  wrong: number;
  /** 落账时间（毫秒），用来算 7 天窗口 */
  at: number;
}

export const TAG_MISS_KEY = 'cc:gaTagMiss:v1';
export const TAG_WINDOW_DAYS = 7;
const MAX_ENTRIES = 300;

function read(): TagMiss[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TAG_MISS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is TagMiss => {
      if (!x || typeof x !== 'object') return false;
      const e = x as Record<string, unknown>;
      return (
        typeof e.gameId === 'string' &&
        typeof e.tag === 'string' &&
        typeof e.wrong === 'number' &&
        typeof e.at === 'number'
      );
    });
  } catch {
    return [];
  }
}

function write(list: TagMiss[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TAG_MISS_KEY, JSON.stringify(list));
  } catch {
    // 存不进去也不影响这一局
  }
}

/** 窗口起点：最近 TAG_WINDOW_DAYS 天（含今天） */
export function windowStart(now: number): number {
  return now - TAG_WINDOW_DAYS * 24 * 3600 * 1000;
}

/**
 * 一局结算时调一次：把这一局答错的题按题型计数落账。
 * 答错但没有标签的题不计（说不出是哪一类，就攒不进画像）。
 */
export function recordTagMisses(gameId: string, answers: RecapAnswer[], now = Date.now()): void {
  if (!gameId || answers.length === 0) return;
  const count = new Map<string, number>();
  for (const a of answers) {
    if (a.ok) continue;
    const tag = typeof a.tag === 'string' ? a.tag.trim() : '';
    if (!tag) continue;
    count.set(tag, (count.get(tag) ?? 0) + 1);
  }
  if (count.size === 0) return;
  const kept = read().filter((e) => e.at >= windowStart(now));
  for (const [tag, wrong] of count) kept.push({ gameId, tag, wrong, at: now });
  kept.sort((a, b) => a.at - b.at);
  write(kept.slice(Math.max(0, kept.length - MAX_ENTRIES)));
}

export interface WeeklyTag {
  gameId: string;
  tag: string;
  wrong: number;
  /** 这几条流水覆盖了几局（同一天同一类只算一次） */
  days: number;
}

/** 本周最该练的几类：按 7 天窗口内的错题数排序（同数按最近一次） */
export function weeklyTopTags(now = Date.now(), limit = 3): WeeklyTag[] {
  const from = windowStart(now);
  const acc = new Map<string, WeeklyTag & { last: number; daySet: Set<number> }>();
  for (const e of read()) {
    if (e.at < from || e.at > now) continue;
    const key = e.gameId + '\u0001' + e.tag;
    const hit = acc.get(key);
    if (hit) {
      hit.wrong += e.wrong;
      hit.last = Math.max(hit.last, e.at);
      hit.daySet.add(Math.floor(e.at / 86400000));
    } else {
      acc.set(key, {
        gameId: e.gameId,
        tag: e.tag,
        wrong: e.wrong,
        days: 0,
        last: e.at,
        daySet: new Set([Math.floor(e.at / 86400000)]),
      });
    }
  }
  return Array.from(acc.values())
    .map((x) => ({
      gameId: x.gameId,
      tag: x.tag,
      wrong: x.wrong,
      days: x.daySet.size,
      last: x.last,
    }))
    .sort((a, b) => b.wrong - a.wrong || b.last - a.last)
    .slice(0, Math.max(0, limit))
    .map((x) => ({ gameId: x.gameId, tag: x.tag, wrong: x.wrong, days: x.days }));
}

/** 本周摸过哪些游戏、哪几类题型（成长册「这周练过 / 还没碰」用） */
export function weeklyCoverage(now = Date.now()): { games: string[]; tags: string[] } {
  const from = windowStart(now);
  const games = new Set<string>();
  const tags = new Set<string>();
  for (const e of read()) {
    if (e.at < from || e.at > now) continue;
    games.add(e.gameId);
    tags.add(e.tag);
  }
  return { games: Array.from(games).sort(), tags: Array.from(tags).sort() };
}

/** 清空流水（成长册「这周重来」用不到，留给测试与调试） */
export function clearTagMisses(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TAG_MISS_KEY);
  } catch {
    // ignore
  }
}
