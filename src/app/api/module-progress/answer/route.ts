import { NextResponse } from 'next/server';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { recordStudyQuizAnswer } from '@/lib/repo/study-quiz';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 作答一次：对错、进度、星级全部由服务端按快照判定；客户端只上报所选选项。
 * attemptId 由客户端为「一次点击」生成：网络重试带同一个 attemptId → 幂等回放。
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = await resolveChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });

  let body: { runId?: unknown; index?: unknown; option?: unknown; attemptId?: unknown };
  try {
    body = await safeJson(req, {});
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }
  const runId = typeof body.runId === 'string' ? body.runId : '';
  if (!runId) return NextResponse.json({ error: '缺少 runId' }, { status: 400 });
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0) {
    return NextResponse.json({ error: '无效的题号' }, { status: 400 });
  }
  const option = typeof body.option === 'string' ? body.option : '';
  if (!option) return NextResponse.json({ error: '无效的选项' }, { status: 400 });
  const attemptId = typeof body.attemptId === 'string' ? body.attemptId : '';
  if (!attemptId || attemptId.length > 100) {
    return NextResponse.json({ error: '缺少 attemptId' }, { status: 400 });
  }

  const outcome = await recordStudyQuizAnswer({
    runId,
    childId,
    questionIndex: index,
    option,
    attemptId,
  });
  if (outcome.kind === 'not_found')
    return NextResponse.json({ error: '对局不存在' }, { status: 404 });
  if (outcome.kind === 'settled')
    return NextResponse.json({ error: '本轮已经结束啦' }, { status: 409 });
  if (outcome.kind === 'bad_order')
    return NextResponse.json(
      { error: '答题顺序不对', currentIndex: outcome.currentIndex },
      { status: 400 }
    );
  if (outcome.kind === 'bad_option')
    return NextResponse.json({ error: '无效的选项' }, { status: 400 });
  const { kind: _kind, ...payload } = outcome;
  return NextResponse.json({ ok: true, ...payload });
}
