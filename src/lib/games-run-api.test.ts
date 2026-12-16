// @vitest-environment node
/**
 * 服务端权威判分路由回归：
 *   POST /api/games/run        → 发 runId + seed 并落 game_runs
 *   POST /api/games/run/finish → 用种子 + 作答流水重放算分，幂等、每日一次入账
 *
 * 关键防伪断言：客户端报的 score 从不被读取；流水不合法 → 400 且不入账。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () => ({
    id: 9101,
    username: 'run-child',
    role: 'child',
    displayName: '跑步娃',
  })),
  resolveChildId: vi.fn(async () => 9101),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { POST as runPOST } from '@/app/api/games/run/route';
import { POST as finishPOST } from '@/app/api/games/run/finish/route';
import { makeRng } from '@/lib/ga-engine';
import { makeRounds, ROUNDS } from '@/lib/game-rules/angle-magic';

const CHILD_ID = 9101;
const SEED = 20261216;

function jsonRequest(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

async function prepareDb() {
  await ensureSchema();
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '跑步娃')",
    args: [CHILD_ID, 'run-child'],
  });
}

async function startRun(gameId: string, level: number, seed?: number) {
  const res = await runPOST(jsonRequest('http://localhost/api/games/run', { gameId, level, seed }));
  return { res, data: await res.json() };
}

describe('POST /api/games/run', () => {
  beforeAll(async () => {
    await prepareDb();
  });
  beforeEach(async () => {
    await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
    await getDb().execute({ sql: 'DELETE FROM completions', args: [] });
  });

  it('发 runId + uint32 种子，并落一行 active 台账', async () => {
    const { res, data } = await startRun('angle-magic', 1);
    expect(res.status).toBe(200);
    expect(typeof data.runId).toBe('string');
    expect(Number.isInteger(data.seed)).toBe(true);
    expect(data.seed).toBeGreaterThanOrEqual(0);
    expect(data.seed).toBeLessThanOrEqual(0xffffffff);
    const row = await getDb().execute({
      sql: 'SELECT child_id, game_id, level, seed, status FROM game_runs WHERE id = ?',
      args: [data.runId],
    });
    expect(row.rows.length).toBe(1);
    expect(Number(row.rows[0].child_id)).toBe(CHILD_ID);
    expect(String(row.rows[0].game_id)).toBe('angle-magic');
    expect(Number(row.rows[0].level)).toBe(1);
    expect(Number(row.rows[0].seed)).toBe(data.seed);
    expect(String(row.rows[0].status)).toBe('active');
  });

  it('显式 seed（URL ?seed=）原样采用，便于复现同一盘', async () => {
    const { data } = await startRun('angle-magic', 1, SEED);
    expect(data.seed).toBe(SEED);
  });

  it('拒绝未知游戏 / 非法关卡 / 非法种子', async () => {
    expect((await startRun('not-a-game', 1)).res.status).toBe(400);
    expect((await startRun('mistake-quest', 1)).res.status).toBe(400);
    expect((await startRun('angle-magic', 0)).res.status).toBe(400);
    expect((await startRun('angle-magic', 4)).res.status).toBe(400);
    expect((await startRun('angle-magic', 1.5)).res.status).toBe(400);
    expect((await startRun('angle-magic', 1, -1)).res.status).toBe(400);
    expect((await startRun('angle-magic', 1, 2 ** 40)).res.status).toBe(400);
  });
});

describe('POST /api/games/run/finish', () => {
  beforeAll(async () => {
    await prepareDb();
  });
  beforeEach(async () => {
    await getDb().execute({ sql: 'DELETE FROM game_runs', args: [] });
    await getDb().execute({ sql: 'DELETE FROM completions', args: [] });
  });

  async function newRun(seed = SEED) {
    const { data } = await startRun('angle-magic', 1, seed);
    return data.runId as string;
  }

  it('合法流水：分数由服务端重放算出并入账（不读客户端 score）', async () => {
    const runId = await newRun();
    const rounds = makeRounds(makeRng(SEED), ROUNDS[1]);
    const actions = rounds.map((r) => r.target); // 全部正中靶心 → 200 分
    const res = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', {
        runId,
        actions,
        score: 999999, // 客户端夹带的伪造分数必须被忽略
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.score).toBe(200);
    expect(data.gained).toBe(200);
    expect(data.message).toContain('200');

    const comp = await getDb().execute({
      sql: 'SELECT points, source FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(comp.rows.length).toBe(1);
    expect(Number(comp.rows[0].points)).toBe(200);
    expect(String(comp.rows[0].source)).toBe('angle-magic');

    const run = await getDb().execute({
      sql: 'SELECT status, score, gained, actions FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(String(run.rows[0].status)).toBe('settled');
    expect(Number(run.rows[0].score)).toBe(200);
    expect(Number(run.rows[0].gained)).toBe(200);
    expect(JSON.parse(String(run.rows[0].actions))).toEqual(actions);
  });

  it('重复提交同一局：幂等回存档，不重复入账', async () => {
    const runId = await newRun();
    const actions = makeRounds(makeRng(SEED), ROUNDS[1]).map((r) => r.target);
    const first = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId, actions })
    );
    expect(first.status).toBe(200);
    const again = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId, actions: [] })
    );
    expect(again.status).toBe(200);
    const data = await again.json();
    expect(data.score).toBe(200);
    expect(data.gained).toBe(200);
    const comp = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(comp.rows[0].n)).toBe(1);
  });

  it('同日同游戏第二局：照常算分，但 gained=0 并提示明天再来', async () => {
    const actions = makeRounds(makeRng(SEED), ROUNDS[1]).map((r) => r.target);
    const first = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId: await newRun(), actions })
    );
    expect((await first.json()).gained).toBe(200);
    const second = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId: await newRun(), actions })
    );
    expect(second.status).toBe(200);
    const data = await second.json();
    expect(data.gained).toBe(0);
    expect(data.score).toBe(200);
    expect(data.message).toContain('明天再来');
    const comp = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(comp.rows[0].n)).toBe(1);
  });

  it('伪造流水（多交一步 / 空流水凑分）：400，台账保持 active，不入账', async () => {
    const runId = await newRun();
    const actions = makeRounds(makeRng(SEED), ROUNDS[1]).map((r) => r.target);
    const res = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId, actions: [...actions, 90] })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('校验未通过');
    const run = await getDb().execute({
      sql: 'SELECT status FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(String(run.rows[0].status)).toBe('active');
    const comp = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(comp.rows[0].n)).toBe(0);

    // 凑和不足（math-challenge 起始目标 10，只交 [1]）→ 同样 400，不拿分
    const { data } = await startRun('math-challenge', 1, 7);
    const res2 = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId: data.runId, actions: [[1]] })
    );
    expect(res2.status).toBe(400);
  });

  it('缺少 runId → 400；不存在 / 不是自己的局 → 404', async () => {
    const missing = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { actions: [] })
    );
    expect(missing.status).toBe(400);
    const notFound = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId: 'no-such-run', actions: [] })
    );
    expect(notFound.status).toBe(404);

    const runId = await newRun();
    await getDb().execute({
      sql: 'UPDATE game_runs SET child_id = ? WHERE id = ?',
      args: [CHILD_ID + 1, runId],
    });
    const others = await finishPOST(
      jsonRequest('http://localhost/api/games/run/finish', { runId, actions: [] })
    );
    expect(others.status).toBe(404);
  });
});
