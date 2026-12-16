import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { dateStr } from '@/lib/date';
import { getDueMistakes } from '@/lib/repo/practice';
import { createMistakeQuestRun } from '@/lib/repo/mistake-quest';
import {
  buildQuest,
  questSeed,
  MISTAKE_QUEST_GAME_ID,
  toQuestMistakeSource,
  toQuestPublicQuestion,
} from '@/lib/mistake-quest';

export const dynamic = 'force-dynamic';

/**
 * 错题闯关开局：到期错题 → buildQuest 生成题面 → 题目（含答案）快照落库，
 * 只把不含 answer / wrong 的题面发回客户端。种子缺省按当天日期固定（同一天复现同一局）。
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const body = await safeJson<{ seed?: unknown }>(req, {});
  let seed: number;
  if (body.seed === undefined || body.seed === null) {
    seed = questSeed(dateStr());
  } else {
    const n = Number(body.seed);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
      return NextResponse.json({ error: '无效的种子' }, { status: 400 });
    }
    seed = n >>> 0;
  }
  const rows = await getDueMistakes(user.id, dateStr());
  const questions = buildQuest(rows.map(toQuestMistakeSource), seed);
  if (questions.length === 0) {
    return NextResponse.json({ ok: true, runId: null, seed, dueTotal: 0, questions: [] });
  }
  const runId = randomUUID();
  await createMistakeQuestRun({ runId, childId: user.id, seed, questions });
  return NextResponse.json({
    ok: true,
    runId,
    gameId: MISTAKE_QUEST_GAME_ID,
    level: 1,
    seed,
    dueTotal: rows.length,
    questions: questions.map(toQuestPublicQuestion),
  });
}
