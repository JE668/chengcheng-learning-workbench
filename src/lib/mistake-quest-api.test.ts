// @vitest-environment node
/**
 * 错题闯关服务端权威判分回归（v30）：
 *   POST /api/mistake-quest/run    → 到期错题 → 快照落库，只回不含答案的题面
 *   POST /api/mistake-quest/answer → 服务端判对错、记流水、推进 SM-2
 *   POST /api/mistake-quest/finish → 按快照 + 流水重放算分，每日一次入账
 *
 * 关键防伪断言：客户端自报的 score 从不被读取；非法选项 / 乱序 / 越权都被拒。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () => ({
    id: 9201,
    username: 'quest-child',
    role: 'child',
    displayName: '闯关娃',
  })),
  resolveChildId: vi.fn(async () => 9201),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { POST as runPOST } from '@/app/api/mistake-quest/run/route';
import { POST as answerPOST } from '@/app/api/mistake-quest/answer/route';
import { POST as finishPOST } from '@/app/api/mistake-quest/finish/route';
import { createMistakeQuestRun, getMistakeQuestSnapshot } from '@/lib/repo/mistake-quest';
import { addDays, dateStr } from '@/lib/date';
import type { QuestQuestion } from '@/lib/mistake-quest';

const CHILD_ID = 9201;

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
    sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '闯关娃')",
    args: [CHILD_ID, 'quest-child'],
  });
}

async function addMistake(
  id: number,
  answer: string,
  wrong: string,
  prompt: string,
  subject = '数学',
  kind = '口算',
  nextReview = '2000-01-01'
) {
  await getDb().execute({
    sql: 'INSERT INTO mistakes (id, child_id, subject, kind, prompt, answer, wrong, next_review, interval_days, reps, easiness_factor, resolved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 2.5, 0)',
    args: [id, CHILD_ID, subject, kind, prompt, answer, wrong, nextReview],
  });
}

async function startQuest(seed = 42) {
  const res = await runPOST(jsonRequest('http://localhost/api/mistake-quest/run', { seed }));
  const data = await res.json();
  return { res, data };
}

beforeAll(async () => {
  await prepareDb();
});

beforeEach(async () => {
  await getDb().execute({
    sql: 'DELETE FROM mistake_quest_runs WHERE child_id = ?',
    args: [CHILD_ID],
  });
  await getDb().execute({ sql: 'DELETE FROM game_runs WHERE child_id = ?', args: [CHILD_ID] });
  await getDb().execute({ sql: 'DELETE FROM completions WHERE child_id = ?', args: [CHILD_ID] });
  await getDb().execute({ sql: 'DELETE FROM mistakes WHERE child_id = ?', args: [CHILD_ID] });
});

describe('POST /api/mistake-quest/run', () => {
  it('开局只发不含答案的题面：快照（含答案）落库，台账是 active', async () => {
    await addMistake(92001, '7', '6', '3 + 4 = ?', '数学', '口算', '2000-01-01');
    await addMistake(92002, 'hǎo', 'hào', '「好」的拼音？', '语文', '拼音', '2000-01-02');
    const { res, data } = await startQuest(42);
    expect(res.status).toBe(200);
    expect(typeof data.runId).toBe('string');
    expect(data.gameId).toBe('mistake-quest');
    expect(data.level).toBe(1);
    expect(data.seed).toBe(42);
    expect(data.dueTotal).toBe(2);
    expect(data.questions).toHaveLength(2);
    for (const q of data.questions) {
      expect('answer' in q).toBe(false);
      expect('wrong' in q).toBe(false);
      expect(Array.isArray(q.options)).toBe(true);
    }
    const snap = await getMistakeQuestSnapshot(data.runId);
    expect(snap?.map((q) => q.id)).toEqual([92001, 92002]);
    expect(snap?.[0].answer).toBe('7');
    const g = await getDb().execute({
      sql: 'SELECT child_id, game_id, level, seed, status FROM game_runs WHERE id = ?',
      args: [data.runId],
    });
    expect(g.rows).toHaveLength(1);
    expect(Number(g.rows[0].child_id)).toBe(CHILD_ID);
    expect(String(g.rows[0].game_id)).toBe('mistake-quest');
    expect(Number(g.rows[0].seed)).toBe(42);
    expect(String(g.rows[0].status)).toBe('active');
  });

  it('同一种子复现同一局（题序与选项顺序一致）', async () => {
    await addMistake(92001, '7', '6', '3 + 4 = ?');
    await addMistake(92002, 'hǎo', 'hào', '「好」的拼音？', '语文', '拼音', '2000-01-02');
    const a = await startQuest(42);
    const b = await startQuest(42);
    expect(a.data.questions).toEqual(b.data.questions);
    expect(a.data.runId).not.toBe(b.data.runId);
  });

  it('今天没有到期错题：questions 为空数组、runId=null，不落台账', async () => {
    const { res, data } = await startQuest(42);
    expect(res.status).toBe(200);
    expect(data.questions).toEqual([]);
    expect(data.runId).toBeNull();
    expect(data.dueTotal).toBe(0);
    const g = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM game_runs WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(g.rows[0].n)).toBe(0);
    const s = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM mistake_quest_runs WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(s.rows[0].n)).toBe(0);
  });

  it('拒绝非法种子', async () => {
    for (const seed of [-1, 1.5, 2 ** 40, 'abc']) {
      const res = await runPOST(jsonRequest('http://localhost/api/mistake-quest/run', { seed }));
      expect(res.status).toBe(400);
    }
  });
});

describe('POST /api/mistake-quest/answer', () => {
  let runId = '';
  let questions: QuestQuestion[] = [];

  beforeEach(async () => {
    await addMistake(92001, '7', '6', '3 + 4 = ?', '数学', '口算', '2000-01-01');
    await addMistake(92002, 'hǎo', 'hào', '「好」的拼音？', '语文', '拼音', '2000-01-02');
    const { data } = await startQuest(42);
    runId = data.runId;
    questions = (await getMistakeQuestSnapshot(runId)) ?? [];
  });

  it('答对：返回 correct / answer，记流水并推进复习计划', async () => {
    const q0 = questions[0];
    const res = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', {
        runId,
        index: 0,
        option: q0.answer,
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      ok: true,
      index: 0,
      action: q0.answer,
      correct: true,
      answer: q0.answer,
      wrong: q0.wrong,
      recorded: true,
    });
    const run = await getDb().execute({
      sql: 'SELECT actions FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(JSON.parse(String(run.rows[0].actions))).toEqual([q0.answer]);
    const m = await getDb().execute({
      sql: 'SELECT next_review, resolved FROM mistakes WHERE id = ?',
      args: [q0.id],
    });
    expect(String(m.rows[0].next_review) > dateStr()).toBe(true);
    expect(Number(m.rows[0].resolved)).toBe(1);
  });

  it('答错：correct=false 并回传正确答案与上次错答，复习排到明天', async () => {
    const q0 = questions[0];
    const bad = q0.options.find((o) => o !== q0.answer);
    expect(typeof bad).toBe('string');
    const res = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', { runId, index: 0, option: bad })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.correct).toBe(false);
    expect(data.answer).toBe(q0.answer);
    expect(data.wrong).toBe(q0.wrong);
    expect(data.action).toBe(bad);
    const m = await getDb().execute({
      sql: 'SELECT next_review, resolved FROM mistakes WHERE id = ?',
      args: [q0.id],
    });
    expect(String(m.rows[0].next_review)).toBe(addDays(dateStr(), 1));
    expect(Number(m.rows[0].resolved)).toBe(0);
  });

  it('拒绝不在选项里的答案、越界题号、乱序提交；流水保持为空', async () => {
    const q0 = questions[0];
    const q1 = questions[1];
    const bodies = [
      { runId, index: 0, option: 'not-an-option' },
      { runId, index: 0, option: q0.answer + 'x' },
      { runId, index: 0, option: '' },
      { runId, index: 99, option: q0.answer },
      { runId, index: -1, option: q0.answer },
      { runId, index: 0.5, option: q0.answer },
      { runId, index: 1, option: q1.options[0] },
    ];
    for (const body of bodies) {
      const res = await answerPOST(jsonRequest('http://localhost/api/mistake-quest/answer', body));
      expect(res.status).toBe(400);
    }
    const run = await getDb().execute({
      sql: 'SELECT actions FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(run.rows[0].actions).toBeNull();
  });

  it('对局不存在 / 不是自己的局 → 404，且不写流水', async () => {
    const q0 = questions[0];
    const missing = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', {
        runId: 'nope',
        index: 0,
        option: q0.answer,
      })
    );
    expect(missing.status).toBe(404);
    await createMistakeQuestRun({ runId: 'other-run', childId: 9299, seed: 42, questions });
    const other = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', {
        runId: 'other-run',
        index: 0,
        option: q0.answer,
      })
    );
    expect(other.status).toBe(404);
    const run = await getDb().execute({
      sql: 'SELECT actions FROM game_runs WHERE id = ?',
      args: ['other-run'],
    });
    expect(run.rows[0].actions).toBeNull();
    await getDb().execute({ sql: "DELETE FROM game_runs WHERE id = 'other-run'", args: [] });
  });

  it('同一题重复提交（网络重试）幂等：流水不重复、复习计划不二次推进', async () => {
    const q0 = questions[0];
    const first = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', {
        runId,
        index: 0,
        option: q0.answer,
      })
    );
    expect((await first.json()).recorded).toBe(true);
    const before = await getDb().execute({
      sql: 'SELECT reps, interval_days, next_review FROM mistakes WHERE id = ?',
      args: [q0.id],
    });
    const again = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', {
        runId,
        index: 0,
        option: q0.answer,
      })
    );
    expect(again.status).toBe(200);
    const d = await again.json();
    expect(d.recorded).toBe(false);
    expect(d.correct).toBe(true);
    const after = await getDb().execute({
      sql: 'SELECT reps, interval_days, next_review FROM mistakes WHERE id = ?',
      args: [q0.id],
    });
    expect(after.rows[0]).toEqual(before.rows[0]);
    // 重试时换了选项也不会改写第一次记下的判定
    const alt = q0.options.find((o) => o !== q0.answer);
    const third = await answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', { runId, index: 0, option: alt })
    );
    const d3 = await third.json();
    expect(d3.correct).toBe(true);
    expect(d3.action).toBe(q0.answer);
    const run = await getDb().execute({
      sql: 'SELECT actions FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(JSON.parse(String(run.rows[0].actions))).toHaveLength(1);
  });
});

describe('POST /api/mistake-quest/finish', () => {
  let runId = '';
  let questions: QuestQuestion[] = [];

  async function answer(option: string, index = 0) {
    return answerPOST(
      jsonRequest('http://localhost/api/mistake-quest/answer', { runId, index, option })
    );
  }

  beforeEach(async () => {
    await addMistake(92001, '7', '6', '3 + 4 = ?', '数学', '口算', '2000-01-01');
    await addMistake(92002, 'hǎo', 'hào', '「好」的拼音？', '语文', '拼音', '2000-01-02');
    const { data } = await startQuest(42);
    runId = data.runId;
    questions = (await getMistakeQuestSnapshot(runId)) ?? [];
  });

  it('答满全对：服务端按快照重放 15+20+20=55，积分入账并结算（忽略客户端 score）', async () => {
    for (let i = 0; i < questions.length; i++) {
      const r = await answer(questions[i].answer, i);
      expect(r.status).toBe(200);
    }
    const res = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId, score: 1e9 })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      ok: true,
      runId,
      gameId: 'mistake-quest',
      score: 55,
      correct: 2,
      total: 2,
      gained: 55,
    });
    expect(String(data.message)).toContain('55');
    const c = await getDb().execute({
      sql: 'SELECT points, source FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(c.rows).toHaveLength(1);
    expect(Number(c.rows[0].points)).toBe(55);
    expect(String(c.rows[0].source)).toBe('mistake-quest');
    const run = await getDb().execute({
      sql: 'SELECT status, score, gained FROM game_runs WHERE id = ?',
      args: [runId],
    });
    expect(String(run.rows[0].status)).toBe('settled');
    expect(Number(run.rows[0].score)).toBe(55);
    expect(Number(run.rows[0].gained)).toBe(55);
  });

  it('答错一题再对一题：没有全对奖励，重放得分 15', async () => {
    const q0 = questions[0];
    const bad = q0.options.find((o) => o !== q0.answer) as string;
    await answer(bad, 0);
    await answer(questions[1].answer, 1);
    const res = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.score).toBe(15);
    expect(data.correct).toBe(1);
    expect(data.total).toBe(2);
    expect(data.gained).toBe(15);
  });

  it('重复交卷幂等：第二次回同一份存档，completions 不新增', async () => {
    await answer(questions[0].answer, 0);
    await answer(questions[1].answer, 1);
    const first = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId })
    );
    expect(first.status).toBe(200);
    const again = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId })
    );
    expect(again.status).toBe(200);
    const d = await again.json();
    expect(d.score).toBe(55);
    expect(d.gained).toBe(55);
    expect(d.message).toContain('55');
    const c = await getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM completions WHERE child_id = ?',
      args: [CHILD_ID],
    });
    expect(Number(c.rows[0].n)).toBe(1);
  });

  it('同一天再闯一局：分数照算，但积分不再入账（gained=0）', async () => {
    await answer(questions[0].answer, 0);
    await answer(questions[1].answer, 1);
    await finishPOST(jsonRequest('http://localhost/api/mistake-quest/finish', { runId }));
    await addMistake(92003, '9', '8', '4 + 5 = ?');
    const second = await startQuest(7);
    const snap2 = (await getMistakeQuestSnapshot(second.data.runId)) ?? [];
    for (let i = 0; i < snap2.length; i++) {
      await answerPOST(
        jsonRequest('http://localhost/api/mistake-quest/answer', {
          runId: second.data.runId,
          index: i,
          option: snap2[i].answer,
        })
      );
    }
    const res = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId: second.data.runId })
    );
    expect(res.status).toBe(200);
    const d = await res.json();
    // 第二局只有 1 道剩余错题：答对 15 + 全对奖励 20 = 35
    expect(d.score).toBe(35);
    expect(d.gained).toBe(0);
    expect(String(d.message)).toContain('今天已经玩过');
  });

  it('已结算的局再作答 → 409；别人的局 / 不存在的局 → 404', async () => {
    await answer(questions[0].answer, 0);
    await answer(questions[1].answer, 1);
    await finishPOST(jsonRequest('http://localhost/api/mistake-quest/finish', { runId }));
    const late = await answer('anything', 0);
    expect(late.status).toBe(409);
    const other = await finishPOST(
      jsonRequest('http://localhost/api/mistake-quest/finish', { runId: 'not-mine' })
    );
    expect(other.status).toBe(404);
    const noRun = await finishPOST(jsonRequest('http://localhost/api/mistake-quest/finish', {}));
    expect(noRun.status).toBe(400);
  });
});
