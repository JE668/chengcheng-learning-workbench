// @vitest-environment node
/**
 * GET /api/games/stats 回归：
 *   - 未登录 401；家长名下没有孩子 404（不越权回退到「第一个孩子」）
 *   - 只统计 status='settled' 且属于当前孩子的局
 *   - 局数 / 最高分 / 最高档位按 game_id 聚合
 *
 * 这份数据是「换设备星星不灭」的服务端底账，口径必须与家长看板（game-report）同表同条件。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  user: null as null | {
    id: number;
    username: string;
    role: 'child' | 'parent';
    displayName: string;
  },
}));

vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () => hoisted.user),
  resolveChildId: vi.fn(async () => hoisted.user?.id ?? null),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { GET } from '@/app/api/games/stats/route';

const CHILD_ID = 9201;
const OTHER_CHILD_ID = 9202;
const PARENT_ID = 9200;

async function prepareDb() {
  await ensureSchema();
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '统计娃')",
    args: [CHILD_ID, 'stats-child'],
  });
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '别人家娃')",
    args: [OTHER_CHILD_ID, 'stats-other'],
  });
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'parent', '统计家长')",
    args: [PARENT_ID, 'stats-parent'],
  });
}

async function seedRun(input: {
  id: string;
  childId: number;
  gameId: string;
  level: number;
  score: number;
  status?: 'active' | 'settled';
  /** SQLite datetime 表达式，如 "-2 hours" */
  ago?: string;
}) {
  await getDb().execute({
    sql: `INSERT INTO game_runs (id, child_id, game_id, level, seed, status, score, started_at, settled_at)
          VALUES (?, ?, ?, ?, 7, ?, ?, datetime('now', ?), datetime('now'))`,
    args: [
      input.id,
      input.childId,
      input.gameId,
      input.level,
      input.status ?? 'settled',
      input.score,
      input.ago ?? '-1 hours',
    ],
  });
}

async function callGet() {
  const res = await GET();
  return { status: res.status, data: await res.json() };
}

beforeAll(async () => {
  await prepareDb();
});

beforeEach(async () => {
  await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
  hoisted.user = null;
});

describe('GET /api/games/stats', () => {
  it('未登录 → 401', async () => {
    const { status, data } = await callGet();
    expect(status).toBe(401);
    expect(data.error).toBe('未登录');
  });

  it('家长名下没有孩子 → 404', async () => {
    hoisted.user = {
      id: PARENT_ID,
      username: 'stats-parent',
      role: 'parent',
      displayName: '统计家长',
    };
    await seedRun({ id: 'r1', childId: CHILD_ID, gameId: 'math-challenge', level: 1, score: 10 });
    const { status, data } = await callGet();
    expect(status).toBe(404);
    expect(data.error).toBe('没有孩子账号');
  });

  it('孩子视角：按 game_id 聚合局数 / 最高分 / 最高档位', async () => {
    hoisted.user = { id: CHILD_ID, username: 'stats-child', role: 'child', displayName: '统计娃' };
    await seedRun({ id: 'r1', childId: CHILD_ID, gameId: 'math-challenge', level: 1, score: 10 });
    await seedRun({ id: 'r2', childId: CHILD_ID, gameId: 'math-challenge', level: 2, score: 30 });
    await seedRun({ id: 'r3', childId: CHILD_ID, gameId: 'math-challenge', level: 2, score: 20 });
    await seedRun({ id: 'r4', childId: CHILD_ID, gameId: 'word-bake', level: 3, score: 5 });
    const { status, data } = await callGet();
    expect(status).toBe(200);
    expect(data.stats['math-challenge']).toEqual({ best: 30, plays: 3, level: 2 });
    expect(data.stats['word-bake']).toEqual({ best: 5, plays: 1, level: 3 });
  });

  it('active 未结算的局不算（半局不能给星星）', async () => {
    hoisted.user = { id: CHILD_ID, username: 'stats-child', role: 'child', displayName: '统计娃' };
    await seedRun({
      id: 'a1',
      childId: CHILD_ID,
      gameId: 'math-challenge',
      level: 3,
      score: 99,
      status: 'active',
    });
    const { status, data } = await callGet();
    expect(status).toBe(200);
    expect(data.stats).toEqual({});
  });

  it('别的孩子的记录不混进来（多娃隔离）', async () => {
    hoisted.user = { id: CHILD_ID, username: 'stats-child', role: 'child', displayName: '统计娃' };
    await seedRun({
      id: 'o1',
      childId: OTHER_CHILD_ID,
      gameId: 'math-challenge',
      level: 3,
      score: 80,
    });
    await seedRun({ id: 'm1', childId: CHILD_ID, gameId: 'math-challenge', level: 1, score: 4 });
    const { data } = await callGet();
    expect(data.stats['math-challenge']).toEqual({ best: 4, plays: 1, level: 1 });
  });
  it('同时返回最近五次成绩与默契值（都由台账派生）', async () => {
    hoisted.user = { id: CHILD_ID, username: 'stats-child', role: 'child', displayName: '统计娃' };
    await seedRun({
      id: 'r1',
      childId: CHILD_ID,
      gameId: 'math-challenge',
      level: 1,
      score: 10,
      ago: '-3 hours',
    });
    await seedRun({
      id: 'r2',
      childId: CHILD_ID,
      gameId: 'math-challenge',
      level: 1,
      score: 30,
      ago: '-1 hours',
    });
    await seedRun({ id: 'r3', childId: CHILD_ID, gameId: 'word-bake', level: 1, score: 5 });
    const { status, data } = await callGet();
    expect(status).toBe(200);
    // 旧→新
    expect(data.recent['math-challenge']).toEqual([10, 30]);
    expect(data.recent['word-bake']).toEqual([5]);
    // courageping 守 math-challenge：20 + 40 = 60；singping 守 word-bake：10 + 5 = 15
    expect(data.bond.courageping).toEqual({ xp: 60, plays: 2 });
    expect(data.bond.singping).toEqual({ xp: 15, plays: 1 });
  });
});
