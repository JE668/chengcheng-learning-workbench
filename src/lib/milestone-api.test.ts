// @vitest-environment node
/**
 * 非闯关模块里程碑上报的服务端钳制（/api/module-progress/milestone）集成回归。
 *
 * 旧版 POST /api/module-progress 把客户端给的 stars 原样落库，一次请求即可刷满星；
 * 现在服务端：① 白名单模块；② 闯关模块拒绝自报；③ 星级截断 0~3；
 * ④ 单次最多「历史最佳 + 1」；⑤ 进度证据 correct/total 必须自洽。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const authState = vi.hoisted(() => ({ childId: 9401, loggedIn: true }));
vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () =>
    authState.loggedIn
      ? {
          id: authState.childId,
          username: 'milestone-child-' + authState.childId,
          role: 'child',
          displayName: '打卡娃',
        }
      : null
  ),
  resolveChildId: vi.fn(async () => (authState.loggedIn ? authState.childId : null)),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { POST as milestonePOST } from '@/app/api/module-progress/milestone/route';
import { getModuleProgress, upsertModuleProgress } from '@/lib/progress-store';

const CHILD_ID = 9401;
const SUBJECT = 'chinese';
/** 非闯关模块：每 7 个字一星，客户端只报「这轮值几星」 */
const MODULE_KEY = 'strokes-order';
/** 已由服务端判分的闯关模块：不接受里程碑上报 */
const QUIZ_MODULE_KEY = 'proverbs';

function jsonRequest(body: unknown): NextRequest {
  return new Request('http://localhost/api/module-progress/milestone', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest;
}

async function report(body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await milestonePOST(jsonRequest(body));
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

async function prepareDb() {
  await ensureSchema();
  await getDb().execute({
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '打卡娃')",
    args: [CHILD_ID, 'milestone-child-' + CHILD_ID],
  });
}

beforeAll(async () => {
  await prepareDb();
});

beforeEach(async () => {
  authState.loggedIn = true;
  authState.childId = CHILD_ID;
  await getDb().execute({
    sql: 'DELETE FROM module_progress WHERE child_id = ?',
    args: [CHILD_ID],
  });
});

describe('POST /api/module-progress/milestone', () => {
  it('未登录 401，未知模块 400，闯关模块 403', async () => {
    authState.loggedIn = false;
    expect((await report({ subject: SUBJECT, moduleKey: MODULE_KEY, stars: 1 })).status).toBe(401);
    authState.loggedIn = true;

    const unknown = await report({ subject: SUBJECT, moduleKey: 'no-such-module', stars: 1 });
    expect(unknown.status).toBe(400);
    expect(unknown.json.error).toBe('未知的学习模块');

    const quiz = await report({ subject: SUBJECT, moduleKey: QUIZ_MODULE_KEY, stars: 3 });
    expect(quiz.status).toBe(403);
    expect(await getModuleProgress(CHILD_ID, SUBJECT, QUIZ_MODULE_KEY)).toBeNull();
  });

  it('星级与证据不合法都拒绝，且不写库', async () => {
    const badStars = await report({ subject: SUBJECT, moduleKey: MODULE_KEY });
    expect(badStars.status).toBe(400);
    expect(badStars.json.error).toBe('无效的星级');

    const badText = await report({ subject: SUBJECT, moduleKey: MODULE_KEY, stars: '两颗' });
    expect(badText.status).toBe(400);

    const overCount = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 1,
      correct: 9,
      total: 8,
    });
    expect(overCount.status).toBe(400);
    expect(overCount.json.error).toBe('无效的进度证据');

    const stringEvidence = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 1,
      correct: '3',
      total: 8,
    });
    expect(stringEvidence.status).toBe(400);
    expect(await getModuleProgress(CHILD_ID, SUBJECT, MODULE_KEY)).toBeNull();
  });

  it('一次请求刷不满星：零最佳最多给 1 星，再报才逐级涨到 3', async () => {
    const first = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 3,
      correct: 21,
      total: 21,
    });
    expect(first.status).toBe(200);
    expect(first.json.stars).toBe(1);
    expect(first.json.clamped).toBe(true);

    const second = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 3,
      correct: 21,
      total: 21,
    });
    expect(second.json.stars).toBe(2);

    const third = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 3,
      correct: 21,
      total: 21,
    });
    expect(third.json.stars).toBe(3);
    expect(third.json.clamped).toBe(false);

    const row = await getModuleProgress(CHILD_ID, SUBJECT, MODULE_KEY);
    expect(row?.stars).toBe(3);
    expect(row?.rounds).toBe(3);
  });

  it('星级不会倒退：报 1 星不会把已有的 3 星冲掉', async () => {
    await upsertModuleProgress(CHILD_ID, SUBJECT, MODULE_KEY, 3);
    const res = await report({
      subject: SUBJECT,
      moduleKey: MODULE_KEY,
      stars: 1,
      correct: 5,
      total: 8,
    });
    expect(res.status).toBe(200);
    expect(res.json.stars).toBe(3);
    expect(res.json.clamped).toBe(true);
    const row = await getModuleProgress(CHILD_ID, SUBJECT, MODULE_KEY);
    expect(row?.stars).toBe(3);
  });

  it('不带证据的老调用点仍然可用', async () => {
    const res = await report({ subject: SUBJECT, moduleKey: MODULE_KEY, stars: 1 });
    expect(res.status).toBe(200);
    expect(res.json.stars).toBe(1);
    expect(res.json.clamped).toBe(false);
  });
});
