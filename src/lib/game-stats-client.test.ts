/**
 * 客户端统计层：服务端形状校验 / 逐字段合并 / 拉取去重 / 档位写回。
 *
 * 这一层是「换设备星星不灭」的最后一环，错一步就会出现
 * 「服务端有 30 分、页面显示 5 分」或「星星对了、开局还从 1 档起步」。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchServerGameStats,
  invalidateGameStatsCache,
  loadMergedBondXp,
  loadMergedGameStats,
  loadMergedRecentScores,
  mergeGameStats,
  normalizeServerProgress,
  normalizeServerStats,
  readLocalGameStats,
} from '@/lib/game-stats-client';
import { getGameBest, getGameLevel, recordGameResult } from '@/lib/game-difficulty';
import { pushRecentResult } from '@/lib/ga-engine';
import { getMokoBond, setMokoBondXp } from '@/lib/moko-bond';
import { games } from '@/lib/moko';

const GAME = games[0].id;

function stubFetch(impl: () => Promise<Response> | Response) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  invalidateGameStatsCache();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('normalizeServerStats', () => {
  it('只保留 games 里存在的 id，其余丢掉', () => {
    const out = normalizeServerStats({
      [GAME]: { best: 30, plays: 4, level: 2 },
      'not-a-game': { best: 99, plays: 9, level: 3 },
    });
    expect(Object.keys(out)).toEqual([GAME]);
    expect(out[GAME]).toEqual({ best: 30, plays: 4, level: 2 });
  });

  it('负数 / NaN / 缺字段 / 非对象都退化成下限，绝不产生 NaN', () => {
    const out = normalizeServerStats({
      [GAME]: { best: 'abc', plays: -3, level: 0 },
    });
    expect(out[GAME]).toEqual({ best: 0, plays: 0, level: 1 });
    expect(normalizeServerStats(null)).toEqual({});
    expect(normalizeServerStats('boom')).toEqual({});
    expect(normalizeServerStats({ [GAME]: null })).toEqual({});
  });

  it('小数截断成整数（星星与解锁只认整数）', () => {
    const out = normalizeServerStats({ [GAME]: { best: 12.9, plays: 2.4, level: 3.7 } });
    expect(out[GAME]).toEqual({ best: 12, plays: 2, level: 3 });
  });
});

describe('mergeGameStats', () => {
  it('按 id 取并集，逐字段取较大值', () => {
    const merged = mergeGameStats(
      { [GAME]: { best: 5, plays: 9, level: 1 } },
      { [GAME]: { best: 40, plays: 2, level: 3 }, other: { best: 1, plays: 1, level: 1 } }
    );
    expect(merged[GAME]).toEqual({ best: 40, plays: 9, level: 3 });
    expect(merged.other).toEqual({ best: 1, plays: 1, level: 1 });
  });

  it('空表不改变另一份', () => {
    const merged = mergeGameStats({}, { [GAME]: { best: 7, plays: 1, level: 2 } }, {});
    expect(merged[GAME]).toEqual({ best: 7, plays: 1, level: 2 });
  });
});

describe('fetchServerGameStats', () => {
  it('同一轮只发一次请求，并发调用共享结果', async () => {
    const fn = stubFetch(() =>
      Promise.resolve(jsonResponse({ stats: { [GAME]: { best: 30, plays: 3, level: 2 } } }))
    );
    const [a, b] = await Promise.all([fetchServerGameStats(), fetchServerGameStats()]);
    await fetchServerGameStats();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a[GAME].best).toBe(30);
  });

  it('接口 500 或返回垃圾时退化成空表，不抛错', async () => {
    stubFetch(() => Promise.resolve(jsonResponse({ error: 'boom' }, false)));
    expect(await fetchServerGameStats()).toEqual({});
    invalidateGameStatsCache();
    stubFetch(() => Promise.reject(new Error('offline')));
    expect(await fetchServerGameStats()).toEqual({});
  });

  it('invalidate 之后重新请求', async () => {
    const fn = stubFetch(() => Promise.resolve(jsonResponse({ stats: {} })));
    await fetchServerGameStats();
    invalidateGameStatsCache();
    await fetchServerGameStats();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('loadMergedGameStats', () => {
  it('本地 ⊕ 服务端，星星用大的一方', async () => {
    recordGameResult(GAME, 8, 3);
    stubFetch(() =>
      Promise.resolve(jsonResponse({ stats: { [GAME]: { best: 30, plays: 9, level: 3 } } }))
    );
    const merged = await loadMergedGameStats();
    expect(merged[GAME]).toEqual({ best: 30, plays: 9, level: 3 });
  });

  it('服务端档位更高时写回 localStorage（下一局从这档起步）', async () => {
    stubFetch(() =>
      Promise.resolve(jsonResponse({ stats: { [GAME]: { best: 12, plays: 4, level: 3 } } }))
    );
    await loadMergedGameStats();
    expect(getGameLevel(GAME)).toBe(3);
    expect(getGameBest(GAME)).toBe(0);
  });

  it('服务端档位更低时绝不把本地档位写低', async () => {
    recordGameResult(GAME, 20, 3);
    recordGameResult(GAME, 20, 3);
    recordGameResult(GAME, 20, 3);
    const before = getGameLevel(GAME);
    stubFetch(() =>
      Promise.resolve(jsonResponse({ stats: { [GAME]: { best: 2, plays: 1, level: 1 } } }))
    );
    const merged = await loadMergedGameStats();
    expect(merged[GAME].level).toBe(before);
    expect(merged[GAME].best).toBe(Math.max(getGameBest(GAME), 2));
  });

  it('readLocalGameStats 覆盖全部游戏 id（没玩过的也是 0/0/1）', () => {
    const all = readLocalGameStats();
    expect(Object.keys(all).sort()).toEqual(games.map((g) => g.id).sort());
    expect(all[GAME]).toEqual({ best: 0, plays: 0, level: 1 });
  });
});
describe('normalizeServerProgress', () => {
  it('三份记忆一起归一：stats / recent / bond', () => {
    const out = normalizeServerProgress({
      stats: { [GAME]: { best: 30, plays: 4, level: 2 } },
      recent: { [GAME]: [1, 2, 3] },
      bond: { courageping: { xp: 130, plays: 2 } },
    });
    expect(out.stats[GAME]).toEqual({ best: 30, plays: 4, level: 2 });
    expect(out.recent[GAME]).toEqual([1, 2, 3]);
    expect(out.bond.courageping).toEqual({ xp: 130, plays: 2 });
  });

  it('缺字段 / 垃圾响应退化成三张空表，不抛错', () => {
    expect(normalizeServerProgress(null)).toEqual({ stats: {}, recent: {}, bond: {} });
    expect(normalizeServerProgress({ stats: 'x', recent: 5, bond: [] })).toEqual({
      stats: {},
      recent: {},
      bond: {},
    });
  });
});

describe('loadMergedRecentScores', () => {
  it('本机只有 1 次、台账有 5 次 → 用台账（换设备后复盘条不空）', async () => {
    pushRecentResult(GAME, 7);
    stubFetch(() =>
      Promise.resolve(jsonResponse({ stats: {}, recent: { [GAME]: [1, 2, 3, 4, 7] } }))
    );
    expect(await loadMergedRecentScores(GAME)).toEqual([1, 2, 3, 4, 7]);
  });

  it('台账更少时用本机（刚打完那一局还没被拉取看到）', async () => {
    pushRecentResult(GAME, 11);
    pushRecentResult(GAME, 12);
    pushRecentResult(GAME, 13);
    stubFetch(() => Promise.resolve(jsonResponse({ recent: { [GAME]: [11, 12] } })));
    expect(await loadMergedRecentScores(GAME)).toEqual([11, 12, 13]);
  });

  it('接口挂了 → 本机列表原样返回', async () => {
    pushRecentResult(GAME, 5);
    stubFetch(() => Promise.reject(new Error('offline')));
    expect(await loadMergedRecentScores(GAME)).toEqual([5]);
  });
});

describe('loadMergedBondXp', () => {
  it('本机 0、台账 130 → 返回 130 并写回 localStorage', async () => {
    stubFetch(() =>
      Promise.resolve(jsonResponse({ bond: { courageping: { xp: 130, plays: 2 } } }))
    );
    expect(await loadMergedBondXp('courageping')).toBe(130);
    expect(getMokoBond('courageping').xp).toBe(130);
  });

  it('本机更高时绝不写低（台账还没看到这一局）', async () => {
    setMokoBondXp('courageping', 400);
    stubFetch(() =>
      Promise.resolve(jsonResponse({ bond: { courageping: { xp: 130, plays: 2 } } }))
    );
    expect(await loadMergedBondXp('courageping')).toBe(400);
    expect(getMokoBond('courageping').xp).toBe(400);
  });

  it('接口挂了 → 本机默契值', async () => {
    setMokoBondXp('singping', 60);
    stubFetch(() => Promise.reject(new Error('offline')));
    expect(await loadMergedBondXp('singping')).toBe(60);
  });
});
