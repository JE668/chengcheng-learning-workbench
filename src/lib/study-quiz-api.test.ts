// @vitest-environment node
/**
 * 学习模块闯关「服务端权威判分」集成回归（v31 study_quiz_runs）。
 *
 *   POST /api/module-progress/run    → 服务端按种子出题落快照，只回不含答案的题面
 *   POST /api/module-progress/answer → 服务端判对错、记流水、答满一轮算星并写 module_progress
 *   POST /api/module-progress        → 已被服务端判分的模块拒绝客户端自报星级（403）
 *
 * 防伪：客户端上报的选项之外一切（对错/进度/星级）都由服务端决定；
 * attemptId 幂等、乱序拒绝、越权 404、答题不泄露答案给未作答的请求。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const authState = vi.hoisted(() => ({ childId: 9301, loggedIn: true }));
vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () =>
    authState.loggedIn
      ? {
          id: authState.childId,
          username: 'quiz-child-' + authState.childId,
          role: 'child',
          displayName: '闯关娃',
        }
      : null
  ),
  resolveChildId: vi.fn(async () => (authState.loggedIn ? authState.childId : null)),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { POST as runPOST } from '@/app/api/module-progress/run/route';
import { POST as answerPOST } from '@/app/api/module-progress/answer/route';
import { POST as legacyPOST } from '@/app/api/module-progress/route';
import { createStudyQuizRun } from '@/lib/repo/study-quiz';
import { buildQuizRun } from '@/lib/study-quiz-bank';
import {
  normalizeQuizVariant,
  resolveQuizRoundSize,
  SERVER_QUIZ_MODULES,
  type BankQuizQuestion,
} from '@/lib/study-quiz-meta';
import { upsertModuleProgress } from '@/lib/progress-store';

const CHILD_ID = 9301;
const OTHER_CHILD = 9302;

function jsonRequest(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest;
}

async function prepareDb() {
  await ensureSchema();
  for (const id of [CHILD_ID, OTHER_CHILD]) {
    await getDb().execute({
      sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '闯关娃')",
      args: [id, 'quiz-child-' + id],
    });
  }
}

async function makeRun(opts: {
  runId: string;
  childId?: number;
  moduleKey?: string;
  variant?: string;
  seed?: number;
}): Promise<BankQuizQuestion[]> {
  const moduleKey = opts.moduleKey ?? 'proverbs';
  const variant = normalizeQuizVariant(moduleKey, opts.variant);
  const seed = opts.seed ?? 123;
  const questions = buildQuizRun(moduleKey, variant, seed);
  if (!questions) throw new Error('no questions for ' + moduleKey);
  await createStudyQuizRun({
    runId: opts.runId,
    childId: opts.childId ?? CHILD_ID,
    subject: SERVER_QUIZ_MODULES[moduleKey].subject,
    moduleKey,
    variant,
    seed,
    questions,
  });
  return questions;
}

async function answer(runId: string, index: number, option: string, attemptId: string) {
  const res = await answerPOST(
    jsonRequest('http://localhost/api/module-progress/answer', { runId, index, option, attemptId })
  );
  return { res, data: await res.json() };
}

function wrongOption(q: BankQuizQuestion): string {
  const wrong = q.options.find((o) => o !== q.answer);
  if (!wrong) throw new Error('no wrong option');
  return wrong;
}

async function moduleProgressRow(childId: number, subject: string, moduleKey: string) {
  const r = await getDb().execute({
    sql: 'SELECT stars, rounds FROM module_progress WHERE child_id = ? AND subject = ? AND module_key = ?',
    args: [childId, subject, moduleKey],
  });
  return r.rows[0] ?? null;
}

async function runRow(runId: string) {
  const r = await getDb().execute({
    sql: 'SELECT status, stars, accuracy, actions FROM study_quiz_runs WHERE run_id = ?',
    args: [runId],
  });
  return r.rows[0] ?? null;
}

beforeAll(async () => {
  await prepareDb();
});

beforeEach(async () => {
  authState.childId = CHILD_ID;
  authState.loggedIn = true;
  await getDb().execute({
    sql: 'DELETE FROM study_quiz_runs WHERE child_id IN (?, ?)',
    args: [CHILD_ID, OTHER_CHILD],
  });
  await getDb().execute({
    sql: 'DELETE FROM module_progress WHERE child_id IN (?, ?)',
    args: [CHILD_ID, OTHER_CHILD],
  });
});

describe('POST /api/module-progress/run', () => {
  it('未登录 401；未知模块 400；坏 JSON 400', async () => {
    authState.loggedIn = false;
    let r = await runPOST(
      jsonRequest('http://localhost/api/module-progress/run', { moduleKey: 'proverbs' })
    );
    expect(r.status).toBe(401);
    authState.loggedIn = true;
    r = await runPOST(
      jsonRequest('http://localhost/api/module-progress/run', { moduleKey: 'not-a-module' })
    );
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('未知的学习模块');
    r = await runPOST(jsonRequest('http://localhost/api/module-progress/run', '{bad json'));
    expect(r.status).toBe(400);
  });

  it('开局只回不含答案的题面，含答案的快照落库', async () => {
    const res = await runPOST(
      jsonRequest('http://localhost/api/module-progress/run', { moduleKey: 'mult-table' })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(typeof data.runId).toBe('string');
    expect(typeof data.seed).toBe('number');
    expect(data.moduleKey).toBe('mult-table');
    expect(data.variant).toBe('default');
    expect(data.roundSize).toBe(10);
    expect(data.items.length).toBe(10);
    // 题面与选项里都不出现 answer 字段
    expect(JSON.stringify(data.items)).not.toContain('"answer"');
    for (const it of data.items) {
      expect(typeof it.prompt.t).toBe('string');
      expect(Array.isArray(it.options)).toBe(true);
      expect('answer' in it).toBe(false);
    }
    const db = await getDb().execute({
      sql: 'SELECT child_id, subject, module_key, variant, seed, questions, status, stars FROM study_quiz_runs WHERE run_id = ?',
      args: [data.runId],
    });
    const row = db.rows[0];
    expect(row, '快照没有落库').toBeTruthy();
    expect(Number(row.child_id)).toBe(CHILD_ID);
    expect(String(row.subject)).toBe('math');
    expect(String(row.module_key)).toBe('mult-table');
    expect(String(row.status)).toBe('active');
    expect(Number(row.seed)).toBe(data.seed);
    const snap = JSON.parse(String(row.questions)) as BankQuizQuestion[];
    expect(snap.length).toBe(10);
    for (const q of snap) {
      expect(typeof q.answer).toBe('string');
      expect(q.options).toContain(q.answer);
    }
  });

  it('poem-fun 按变体出题：picture 6 题 / feihua 8 题，非法变体回退 picture', async () => {
    const pic = await runPOST(
      jsonRequest('http://localhost/api/module-progress/run', {
        moduleKey: 'poem-fun',
        variant: 'bogus',
      })
    );
    expect(pic.status).toBe(200);
    const picData = await pic.json();
    expect(picData.variant).toBe('picture');
    expect(picData.roundSize).toBe(6);
    expect(picData.items.length).toBe(6);
    const fei = await runPOST(
      jsonRequest('http://localhost/api/module-progress/run', {
        moduleKey: 'poem-fun',
        variant: 'feihua',
      })
    );
    const feiData = await fei.json();
    expect(feiData.variant).toBe('feihua');
    expect(feiData.roundSize).toBe(8);
    expect(feiData.items.length).toBe(8);
    expect(feiData.items.every((it: { prompt: { t: string } }) => it.prompt.t === 'feihua')).toBe(
      true
    );
  });

  it('18 个模块都能开局，轮长与清单一致且题面不含答案', async () => {
    for (const key of Object.keys(SERVER_QUIZ_MODULES)) {
      const res = await runPOST(
        jsonRequest('http://localhost/api/module-progress/run', { moduleKey: key })
      );
      expect(res.status, key).toBe(200);
      const data = await res.json();
      const expected = resolveQuizRoundSize(key, data.variant);
      expect(data.roundSize, key).toBe(expected);
      expect(data.items.length, key).toBe(expected);
      expect(JSON.stringify(data.items), key).not.toContain('"answer"');
    }
  });
});

describe('POST /api/module-progress/answer · 判定 / 流水 / 算星', () => {
  it('全对一轮：逐题推进 → 答满 5 题 → done 3 星 → 结算快照 + module_progress', async () => {
    const qs = await makeRun({ runId: 'r-perfect', seed: 123 });
    expect(qs.length).toBe(5);
    for (let i = 0; i < qs.length; i++) {
      const { res, data } = await answer('r-perfect', i, qs[i].answer, 'p-' + i);
      expect(res.status, 'q' + i).toBe(200);
      expect(data.ok).toBe(true);
      expect(data.recorded).toBe(true);
      expect(data.correct).toBe(true);
      expect(data.answer).toBe(qs[i].answer);
      expect(data.right).toBe(i + 1);
      expect(data.attempts).toBe(i + 1);
      expect(data.answered).toBe(i + 1);
      expect(data.currentIndex).toBe(i + 1);
      expect(data.done).toBe(i === qs.length - 1);
      if (i < qs.length - 1) {
        expect(data.stars).toBe(0);
        expect(data.progress).toBeNull();
      } else {
        expect(data.stars).toBe(3);
        expect(data.accuracy).toBe(100);
        expect(data.progress).toMatchObject({
          subject: 'chinese',
          moduleKey: 'proverbs',
          stars: 3,
          rounds: 1,
        });
      }
    }
    const row = await runRow('r-perfect');
    expect(String(row.status)).toBe('settled');
    expect(Number(row.stars)).toBe(3);
    expect(Number(row.accuracy)).toBe(100);
    expect(JSON.parse(String(row.actions))).toHaveLength(5);
    const mp = await moduleProgressRow(CHILD_ID, 'chinese', 'proverbs');
    expect(mp).toBeTruthy();
    expect(Number(mp.stars)).toBe(3);
    expect(Number(mp.rounds)).toBe(1);
  });

  it('答错不前进、可重试；正确率 5/6=83% → 2 星；历史最高星不被低分覆盖，轮次 +1', async () => {
    await upsertModuleProgress(CHILD_ID, 'chinese', 'proverbs', 3);
    const qs = await makeRun({ runId: 'r-wrong-once', seed: 7 });
    // 第 1 题先答错
    let { res, data } = await answer('r-wrong-once', 0, wrongOption(qs[0]), 'w-0');
    expect(res.status).toBe(200);
    expect(data.correct).toBe(false);
    expect(data.answer).toBe(qs[0].answer);
    expect(data.right).toBe(0);
    expect(data.attempts).toBe(1);
    expect(data.answered).toBe(0);
    expect(data.done).toBe(false);
    expect(data.currentIndex).toBe(0);
    expect(data.progress).toBeNull();
    // 同一 attemptId 重放（网络重试）：不重复计次
    ({ res, data } = await answer('r-wrong-once', 0, wrongOption(qs[0]), 'w-0'));
    expect(res.status).toBe(200);
    expect(data.recorded).toBe(false);
    expect(data.attempts).toBe(1);
    expect(data.right).toBe(0);
    // 重试答对第 1 题，再一路答对剩余
    ({ res, data } = await answer('r-wrong-once', 0, qs[0].answer, 'c-0'));
    expect(data.correct).toBe(true);
    expect(data.right).toBe(1);
    expect(data.attempts).toBe(2);
    for (let i = 1; i < qs.length; i++) {
      ({ res, data } = await answer('r-wrong-once', i, qs[i].answer, 'c-' + i));
      expect(res.status).toBe(200);
    }
    expect(data.done).toBe(true);
    expect(data.right).toBe(5);
    expect(data.attempts).toBe(6);
    expect(data.accuracy).toBe(83);
    expect(data.stars).toBe(2);
    const mp = await moduleProgressRow(CHILD_ID, 'chinese', 'proverbs');
    expect(Number(mp.stars), '历史 3 星应保留').toBe(3);
    expect(Number(mp.rounds), '上一轮 + 本轮共 2 轮').toBe(2);
  });

  it('正确率 5/8=63% → 1 星（参与即 1 星）', async () => {
    const qs = await makeRun({ runId: 'r-low', seed: 11 });
    for (let w = 0; w < 3; w++) {
      const { data } = await answer('r-low', 0, wrongOption(qs[0]), 'w-' + w);
      expect(data.correct).toBe(false);
      expect(data.attempts).toBe(w + 1);
      expect(data.currentIndex).toBe(0);
    }
    let last: { done: boolean; stars: number; accuracy: number } = {
      done: false,
      stars: 0,
      accuracy: 0,
    };
    for (let i = 0; i < qs.length; i++) {
      const { res, data } = await answer('r-low', i, qs[i].answer, 'c-' + i);
      expect(res.status).toBe(200);
      last = data;
    }
    expect(last.done).toBe(true);
    expect(last.accuracy).toBe(63);
    expect(last.stars).toBe(1);
  });

  it('正确率 10/11≈91% → 3 星（边界：≥90%）', async () => {
    const qs = await makeRun({ runId: 'r-boundary', moduleKey: 'mult-table', seed: 5 });
    expect(qs.length).toBe(10);
    await answer('r-boundary', 0, wrongOption(qs[0]), 'w-0');
    let data: { done: boolean; stars: number; accuracy: number; attempts: number } = {
      done: false,
      stars: 0,
      accuracy: 0,
      attempts: 0,
    };
    for (let i = 0; i < qs.length; i++) {
      const r = await answer('r-boundary', i, qs[i].answer, 'c-' + i);
      expect(r.res.status).toBe(200);
      data = r.data;
    }
    expect(data.done).toBe(true);
    expect(data.attempts).toBe(11);
    expect(data.accuracy).toBe(91);
    expect(data.stars).toBe(3);
  });

  it('结算后重放最后一次 attemptId 仍拿到 done/星级，不重复加轮次；新 attemptId 409', async () => {
    const qs = await makeRun({ runId: 'r-replay', seed: 21 });
    for (let i = 0; i < qs.length; i++) {
      const { res } = await answer('r-replay', i, qs[i].answer, 'c-' + i);
      expect(res.status).toBe(200);
    }
    const replay = await answer(
      'r-replay',
      qs.length - 1,
      qs[qs.length - 1].answer,
      'c-' + (qs.length - 1)
    );
    expect(replay.res.status).toBe(200);
    expect(replay.data.recorded).toBe(false);
    expect(replay.data.done).toBe(true);
    expect(replay.data.correct).toBe(true);
    expect(replay.data.stars).toBe(3);
    expect(replay.data.accuracy).toBe(100);
    expect(replay.data.attempts).toBe(5);
    expect(replay.data.progress).toMatchObject({ stars: 3, rounds: 1 });
    const mp = await moduleProgressRow(CHILD_ID, 'chinese', 'proverbs');
    expect(Number(mp.rounds), '重放不应让轮次 +1').toBe(1);
    const late = await answer('r-replay', qs.length, 'whatever', 'new-after-settle');
    expect(late.res.status).toBe(409);
    expect(late.data.error).toBe('本轮已经结束啦');
  });

  it('乱序 / 非法选项 / 非法参数都不写流水', async () => {
    const qs = await makeRun({ runId: 'r-invalid', moduleKey: 'mult-table', seed: 9 });
    let r = await answer('r-invalid', 1, qs[1].answer, 'a-1');
    expect(r.res.status).toBe(400);
    expect(r.data.error).toBe('答题顺序不对');
    expect(r.data.currentIndex).toBe(0);
    r = await answer('r-invalid', 0, '不是选项', 'a-2');
    expect(r.res.status).toBe(400);
    expect(r.data.error).toBe('无效的选项');
    r = await answer('r-invalid', -1, qs[0].answer, 'a-3');
    expect(r.res.status).toBe(400);
    r = await answer('r-invalid', 0.5, qs[0].answer, 'a-4');
    expect(r.res.status).toBe(400);
    r = await answer('r-invalid', 0, qs[0].answer, '');
    expect(r.res.status).toBe(400);
    expect(r.data.error).toBe('缺少 attemptId');
    r = await answer('r-invalid', 0, qs[0].answer, 'x'.repeat(101));
    expect(r.res.status).toBe(400);
    const row = await runRow('r-invalid');
    expect(String(row.status)).toBe('active');
    expect(JSON.parse(String(row.actions))).toHaveLength(0);
  });

  it('不存在的对局 404；别人的对局 404 且不写对方流水；未登录 401', async () => {
    const qs = await makeRun({ runId: 'r-owned', seed: 3, childId: OTHER_CHILD });
    let r = await answer('no-such-run', 0, qs[0].answer, 'a-1');
    expect(r.res.status).toBe(404);
    expect(r.data.error).toBe('对局不存在');
    authState.childId = CHILD_ID; // 不是这局的主人
    r = await answer('r-owned', 0, qs[0].answer, 'a-2');
    expect(r.res.status).toBe(404);
    const row = await runRow('r-owned');
    expect(String(row.status)).toBe('active');
    expect(JSON.parse(String(row.actions))).toHaveLength(0);
    authState.loggedIn = false;
    r = await answer('r-owned', 0, qs[0].answer, 'a-3');
    expect(r.res.status).toBe(401);
  });
});

describe('POST /api/module-progress · 旧自报通道护栏', () => {
  it('已服务端判分的模块拒绝客户端自报星级（403 且不写库）', async () => {
    const res = await legacyPOST(
      jsonRequest('http://localhost/api/module-progress', {
        subject: 'math',
        moduleKey: 'mult-table',
        stars: 3,
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain('服务端判分');
    const row = await moduleProgressRow(CHILD_ID, 'math', 'mult-table');
    expect(row).toBeNull();
  });

  it('古诗乐园「诗句排序」迁到服务端判分后，poem-fun 也不再接受自报（403）', async () => {
    const res = await legacyPOST(
      jsonRequest('http://localhost/api/module-progress', {
        subject: 'chinese',
        moduleKey: 'poem-fun',
        stars: 2,
      })
    );
    expect(res.status).toBe(403);
    expect(await moduleProgressRow(CHILD_ID, 'chinese', 'poem-fun')).toBeNull();
  });

  it('没有服务端判分的学习模块（pinyin）仍可自报', async () => {
    const res = await legacyPOST(
      jsonRequest('http://localhost/api/module-progress', {
        subject: 'chinese',
        moduleKey: 'pinyin',
        stars: 1,
      })
    );
    expect(res.status).toBe(200);
    const mp = await moduleProgressRow(CHILD_ID, 'chinese', 'pinyin');
    expect(Number(mp?.stars)).toBe(1);
  });
});
