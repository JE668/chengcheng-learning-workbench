// @vitest-environment node
/**
 * 家长端战绩取数（getGameRunFacts）的回归：
 * 只认已结算、只认本娃、只认窗口内，且按开始时间倒序。
 *
 * 这几条约束都写在 SQL 里（status / child_id / started_at），
 * 一旦有人把 WHERE 写松，家长看板会突然多出「开了局没打完」的假战绩，
 * 或者串到别的孩子身上 —— 属于静默错数据，必须用真库验。
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb, ensureSchema } from '@/lib/db';
import { getBondTotals, getGameRunFacts, getRecentScores } from './game-runs';

const CHILD = 9301;
const OTHER = 9302;

async function seedRun(input: {
  id: string;
  childId?: number;
  gameId?: string;
  level?: number;
  score?: number;
  status?: string;
  /** SQLite datetime 表达式，如 "-2 days" */
  ago?: string;
}) {
  await getDb().execute({
    sql: `INSERT INTO game_runs (id, child_id, game_id, level, seed, status, score, gained, started_at, settled_at)
          VALUES (?, ?, ?, ?, 1234, ?, ?, 0, datetime('now', ?), CASE WHEN ? = 'settled' THEN datetime('now') ELSE NULL END)`,
    args: [
      input.id,
      input.childId ?? CHILD,
      input.gameId ?? 'angle-magic',
      input.level ?? 1,
      input.status ?? 'settled',
      input.score ?? 10,
      input.ago ?? '-1 hours',
      input.status ?? 'settled',
    ],
  });
}

describe('getGameRunFacts', () => {
  beforeAll(async () => {
    await ensureSchema();
    await getDb().execute({
      sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, 'facts-child', '', 'child', '战绩娃')",
      args: [CHILD],
    });
    await getDb().execute({
      sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, 'facts-other', '', 'child', '别人娃')",
      args: [OTHER],
    });
  });

  beforeEach(async () => {
    await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
  });

  it('只返回本娃已结算的局，并按开始时间倒序', async () => {
    await seedRun({ id: 'r-old', score: 5, ago: '-3 days' });
    await seedRun({ id: 'r-new', score: 30, ago: '-1 hours', level: 2 });
    await seedRun({ id: 'r-active', status: 'active' });
    await seedRun({ id: 'r-other', childId: OTHER });

    const facts = await getGameRunFacts(CHILD, 30);
    expect(facts.map((f) => f.score)).toEqual([30, 5]);
    expect(facts[0].level).toBe(2);
    expect(facts[0].startedAt > facts[1].startedAt).toBe(true);
    // day 必须是本地日 YYYY-MM-DD（页面拿它跟 dateStr() 比较）
    expect(facts[0].day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('窗口外的局不返回', async () => {
    await seedRun({ id: 'r-in', ago: '-5 days' });
    await seedRun({ id: 'r-out', ago: '-40 days' });
    const facts = await getGameRunFacts(CHILD, 30);
    expect(facts).toHaveLength(1);
    expect(facts[0].startedAt).toBeTruthy();
  });

  it('limit 生效，且没有战绩时返回空数组', async () => {
    for (let i = 0; i < 5; i++) {
      await seedRun({ id: `r${i}`, score: i, ago: `-${i + 1} hours` });
    }
    const capped = await getGameRunFacts(CHILD, 30, 2);
    expect(capped).toHaveLength(2);
    expect(capped[0].score).toBe(0);

    const none = await getGameRunFacts(999999, 30);
    expect(none).toEqual([]);
  });
});
describe('getRecentScores', () => {
  beforeAll(async () => {
    await ensureSchema();
    await getDb().execute({
      sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, 'recent-child', '', 'child', '复盘娃')",
      args: [CHILD],
    });
  });

  beforeEach(async () => {
    await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
  });

  it('每个游戏取最近 N 局，旧→新，未结算与别的娃不算', async () => {
    for (let i = 1; i <= 7; i++) {
      await seedRun({ id: `m${i}`, score: i, ago: `-${i} hours` });
    }
    await seedRun({ id: 'w1', gameId: 'word-bake', score: 42, ago: '-2 hours' });
    await seedRun({ id: 'a1', status: 'active', score: 99 });
    await seedRun({ id: 'o1', childId: OTHER, score: 88 });

    const out = await getRecentScores(CHILD, 5);
    expect(out['angle-magic']).toEqual([5, 4, 3, 2, 1]);
    expect(out['word-bake']).toEqual([42]);
  });

  it('perGame 被钳制在 1..10，没有记录时返回空对象', async () => {
    for (let i = 1; i <= 12; i++) {
      await seedRun({ id: `m${i}`, score: i, ago: `-${i} hours` });
    }
    const all = await getRecentScores(CHILD, 99);
    expect(all['angle-magic']).toHaveLength(10);
    expect(all['angle-magic'][9]).toBe(1);
    expect(await getRecentScores(999999)).toEqual({});
  });
});

describe('getBondTotals', () => {
  beforeAll(async () => {
    await ensureSchema();
  });

  beforeEach(async () => {
    await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
  });

  it('按游戏累计「每局 10 + min(300, 得分)」，与 bondXpForScore 同口径', async () => {
    await seedRun({ id: 'b1', gameId: 'math-challenge', score: 10 });
    await seedRun({ id: 'b2', gameId: 'math-challenge', score: 300 });
    await seedRun({ id: 'b3', gameId: 'math-challenge', score: 400 });
    await seedRun({ id: 'b4', gameId: 'word-bake', score: 0 });

    const rows = await getBondTotals(CHILD);
    const byGame = Object.fromEntries(rows.map((r) => [r.gameId, r]));
    expect(byGame['math-challenge']).toEqual({ gameId: 'math-challenge', xp: 640, plays: 3 });
    expect(byGame['word-bake']).toEqual({ gameId: 'word-bake', xp: 10, plays: 1 });
  });

  it('未结算的局不计入默契', async () => {
    await seedRun({ id: 'a1', gameId: 'math-challenge', status: 'active', score: 200 });
    expect(await getBondTotals(CHILD)).toEqual([]);
  });
});
