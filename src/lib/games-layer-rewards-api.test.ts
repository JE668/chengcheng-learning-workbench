// @vitest-environment node
/**
 * /api/games/layer-rewards 的回归：
 *   - 未登录 401、家长名下没孩子 404
 *   - 没达标一律 409，且**不写台账**（不能让客户端靠重试把奖励刷出来）
 *   - 达标后领一次成功，再领返回 duplicate 而不是报错
 *   - 未知 layerId 400
 *
 * 达标判定在服务端，客户端只提交 layerId —— 这条边界必须有测试守着。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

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

vi.mock('@/lib/castle', () => ({
  getCastleState: vi.fn(async () => ({ prosperity: 0 })),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { GET, POST } from '@/app/api/games/layer-rewards/route';

const CHILD_ID = 9411;
const PARENT_ID = 9410;

function post(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/games/layer-rewards', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function seedRun(id: string, gameId: string) {
  await getDb().execute({
    sql: `INSERT INTO game_runs (id, child_id, game_id, level, seed, status, score, started_at, settled_at)
          VALUES (?, ?, ?, 1, 7, 'settled', 40, datetime('now'), datetime('now'))`,
    args: [id, CHILD_ID, gameId],
  });
}

beforeAll(async () => {
  await ensureSchema();
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, 'reward-api-child', '', 'child', '领奖娃')",
    args: [CHILD_ID],
  });
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, 'reward-api-parent', '', 'parent', '领奖家长')",
    args: [PARENT_ID],
  });
});

beforeEach(async () => {
  hoisted.user = {
    id: CHILD_ID,
    username: 'reward-api-child',
    role: 'child',
    displayName: '领奖娃',
  };
  await getDb().execute({ sql: 'DELETE FROM layer_rewards', args: [] });
  await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
});

describe('GET /api/games/layer-rewards', () => {
  it('未登录 401', async () => {
    hoisted.user = null;
    expect((await GET()).status).toBe(401);
  });

  it('家长名下没有孩子 404', async () => {
    hoisted.user = {
      id: PARENT_ID,
      username: 'reward-api-parent',
      role: 'parent',
      displayName: '领奖家长',
    };
    expect((await GET()).status).toBe(404);
  });

  it('领过之后能读到', async () => {
    await getDb().execute({
      sql: 'INSERT INTO layer_rewards (child_id, layer_id) VALUES (?, ?)',
      args: [CHILD_ID, 'words'],
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ claimed: ['words'] });
  });
});

describe('POST /api/games/layer-rewards', () => {
  it('没通关到六成 → 409，且台账里没有记录', async () => {
    await seedRun('r1', 'pinyin-eliminate');
    const res = await POST(post({ layerId: 'pinyin' }));
    expect(res.status).toBe(409);
    expect(await GET().then((r) => r.json())).toEqual({ claimed: [] });
  });

  it('通关到六成 → 200，再领一次返回 duplicate', async () => {
    // 拼音码头 7 关，六成向上取整 = 5 关。
    for (const id of [
      'pinyin-eliminate',
      'pinyin-spell',
      'tone-detective',
      'tone-slide',
      'letter-adventure',
    ]) {
      await seedRun('run-' + id, id);
    }
    const first = await POST(post({ layerId: 'pinyin' }));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, claimed: 'pinyin', duplicate: false });
    const again = await POST(post({ layerId: 'pinyin' }));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true, claimed: 'pinyin', duplicate: true });
    expect(await GET().then((r) => r.json())).toEqual({ claimed: ['pinyin'] });
  });

  it('未知的 layerId → 400', async () => {
    expect((await POST(post({ layerId: 'not-a-layer' }))).status).toBe(400);
    expect((await POST(post({}))).status).toBe(400);
  });
});
