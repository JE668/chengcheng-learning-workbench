import { NextResponse } from 'next/server';
import { randomInt, randomUUID } from 'node:crypto';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { normalizeQuizVariant, SERVER_QUIZ_MODULES } from '@/lib/study-quiz-meta';
import { buildQuizRun, toPublicQuestion } from '@/lib/study-quiz-bank';
import { createStudyQuizRun } from '@/lib/repo/study-quiz';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 开一局学习闯关：服务端按 (moduleKey, variant, seed) 从题库出题并落库快照（含答案，只留服务端）。
 * 返回给客户端的 items 不含 answer。
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = await resolveChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });

  let body: { moduleKey?: unknown; variant?: unknown };
  try {
    body = await safeJson(req, {});
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }
  const moduleKey = typeof body.moduleKey === 'string' ? body.moduleKey : '';
  const mod = SERVER_QUIZ_MODULES[moduleKey];
  if (!mod) return NextResponse.json({ error: '未知的学习模块' }, { status: 400 });
  const variant = normalizeQuizVariant(
    moduleKey,
    typeof body.variant === 'string' ? body.variant : undefined
  );
  const seed = randomInt(1, 0x7fffffff);
  const questions = buildQuizRun(moduleKey, variant, seed);
  if (!questions || questions.length === 0) {
    return NextResponse.json({ error: '题库暂时没有题目' }, { status: 500 });
  }
  const runId = randomUUID();
  await createStudyQuizRun({
    runId,
    childId,
    subject: mod.subject,
    moduleKey,
    variant,
    seed,
    questions,
  });
  return NextResponse.json({
    ok: true,
    runId,
    seed,
    moduleKey,
    variant,
    roundSize: questions.length,
    items: questions.map(toPublicQuestion),
  });
}
