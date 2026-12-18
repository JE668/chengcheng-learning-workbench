import { NextResponse } from 'next/server';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { getModuleProgress, upsertModuleProgress } from '@/lib/progress-store';
import { STUDY_MODULES } from '@/lib/study-modules';
import { isServerScoredQuizModule } from '@/lib/study-quiz-meta';
import {
  clampMilestoneStars,
  isMilestoneClamped,
  isValidMilestoneEvidence,
  normalizeMilestoneStars,
} from '@/lib/milestone';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 非闯关模块的里程碑上报（听儿歌 / 认字卡 / 指读 / 听写 / 我的这一天……）。
 *
 * 与旧版 POST /api/module-progress 的区别：旧版把客户端给的 stars 原样落库，
 * 一次请求就能刷满星；这里服务端会用 clampMilestoneStars 钳到「历史最佳 + 1」，
 * 并校验进度证据（correct/total）是否自洽。
 *
 * 已有服务端判分的闯关模块仍然走 /run + /answer，不接受这里的上报。
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = await resolveChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });

  let body: {
    subject?: unknown;
    moduleKey?: unknown;
    stars?: unknown;
    correct?: unknown;
    total?: unknown;
  };
  try {
    body = await safeJson(req, {});
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }
  const subject = typeof body.subject === 'string' ? body.subject : '';
  const moduleKey = typeof body.moduleKey === 'string' ? body.moduleKey : '';
  if (!subject || !moduleKey)
    return NextResponse.json({ error: '缺少 subject/moduleKey' }, { status: 400 });

  // 白名单：只接受 STUDY_MODULES 里真实存在的 (subject, moduleKey)
  const modules = STUDY_MODULES[subject as keyof typeof STUDY_MODULES];
  if (!Array.isArray(modules) || !modules.some((m) => m.key === moduleKey)) {
    return NextResponse.json({ error: '未知的学习模块' }, { status: 400 });
  }
  // 闯关类模块的星级只能由服务端判分产生，这里直接拒绝
  if (isServerScoredQuizModule(moduleKey)) {
    return NextResponse.json(
      { error: '该模块的星级由服务端判分，请通过答题闯关获得' },
      { status: 403 }
    );
  }

  const requested = normalizeMilestoneStars(body.stars);
  if (requested === null) return NextResponse.json({ error: '无效的星级' }, { status: 400 });
  if (!isValidMilestoneEvidence(body.correct, body.total))
    return NextResponse.json({ error: '无效的进度证据' }, { status: 400 });

  const prev = await getModuleProgress(childId, subject, moduleKey);
  const best = prev?.stars ?? 0;
  const stars = clampMilestoneStars(requested, best);
  const row = await upsertModuleProgress(childId, subject, moduleKey, stars);
  // clamped 以「实际落库的星级」为准：报低了不倒退、报高了被压下去都算没有按请求生效
  return NextResponse.json({ ...row, clamped: isMilestoneClamped(requested, row.stars) });
}
