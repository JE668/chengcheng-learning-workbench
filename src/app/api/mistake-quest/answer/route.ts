import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { recordQuestAnswer } from '@/lib/repo/mistake-quest';

export const dynamic = 'force-dynamic';

/**
 * 作答一题：对错由服务端按快照判定并记流水、推进复习计划；
 * 同一题重复提交（网络重试）幂等回放第一次的判定，不重复改复习计划。
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const body = await safeJson<{ runId?: unknown; index?: unknown; option?: unknown }>(req, {});
  const runId = typeof body.runId === 'string' ? body.runId : '';
  if (!runId) return NextResponse.json({ error: '缺少 runId' }, { status: 400 });
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0) {
    return NextResponse.json({ error: '无效的题号' }, { status: 400 });
  }
  if (typeof body.option !== 'string' || !body.option) {
    return NextResponse.json({ error: '无效的选项' }, { status: 400 });
  }
  const outcome = await recordQuestAnswer({
    runId,
    childId: user.id,
    index,
    option: body.option,
  });
  if (outcome.kind === 'not_found')
    return NextResponse.json({ error: '对局不存在' }, { status: 404 });
  if (outcome.kind === 'settled')
    return NextResponse.json({ error: '本局已经结束啦' }, { status: 409 });
  if (outcome.kind === 'out_of_range')
    return NextResponse.json({ error: '无效的题号' }, { status: 400 });
  if (outcome.kind === 'bad_option')
    return NextResponse.json({ error: '无效的选项' }, { status: 400 });
  if (outcome.kind === 'bad_order')
    return NextResponse.json({ error: '答题顺序不对' }, { status: 400 });
  return NextResponse.json({
    ok: true,
    index,
    action: outcome.action,
    correct: outcome.correct,
    answer: outcome.answer,
    wrong: outcome.wrong,
    recorded: outcome.recorded,
  });
}
