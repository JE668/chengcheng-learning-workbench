import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildPoints } from '@/lib/db';
import { safeJson } from '@/lib/safe-json';
import { dateStr } from '@/lib/date';
import { verifyGameRun } from '@/lib/game-verify';
import { getGameRun, settleGameRun } from '@/lib/repo/game-runs';
import { claimDailyGameCompletion } from '@/lib/repo/tasks';

export const dynamic = 'force-dynamic';

/**
 * 交卷：客户端只上报「这是哪一局 + 作答流水」，分数由服务端用开局种子重放算出。
 * 已结算的局直接回存档（幂等）；流水不合法（越界 / 顺序不符 / 凑和不等于目标…）→ 400 不入账。
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const body = await safeJson<{ runId?: unknown; actions?: unknown }>(req, {});
  const runId = typeof body.runId === 'string' ? body.runId : '';
  if (!runId) return NextResponse.json({ error: '缺少 runId' }, { status: 400 });
  const run = await getGameRun(runId);
  // 不存在 / 不是自己的局，一律 404：不泄露别人的 runId 是否存在。
  if (!run || run.childId !== user.id) {
    return NextResponse.json({ error: '对局不存在' }, { status: 404 });
  }
  if (run.status === 'settled') {
    const balance = await getChildPoints(user.id);
    const message =
      run.gained > 0
        ? `游戏完成，获得 ${run.gained} 积分！`
        : run.score > 0
          ? '今天已经玩过这个游戏啦，明天再来挑战！'
          : '游戏完成，获得 0 积分！';
    return NextResponse.json({
      ok: true,
      runId: run.id,
      gameId: run.gameId,
      score: run.score,
      gained: run.gained,
      balance,
      message,
    });
  }
  const actions = Array.isArray(body.actions) ? body.actions : [];
  const verified = verifyGameRun(run.gameId, run.seed, run.level, actions, run.elapsedSeconds);
  if (!verified) {
    return NextResponse.json({ error: '对局数据校验未通过，本局成绩未入账' }, { status: 400 });
  }
  const score = verified.score;
  // 同一孩子同一游戏每天只入账一次（沿用既有口径）；今天已领过仍算通关，只是 gained=0。
  const affected = await claimDailyGameCompletion(user.id, score, run.gameId, dateStr());
  const gained = affected > 0 ? score : 0;
  const settled = await settleGameRun(run.id, { score, gained, actions });
  if (!settled) {
    const latest = await getGameRun(run.id);
    const balance = await getChildPoints(user.id);
    return NextResponse.json({
      ok: true,
      runId: run.id,
      gameId: run.gameId,
      score: latest?.score ?? score,
      gained: latest?.gained ?? gained,
      balance,
      message:
        (latest?.gained ?? gained) > 0
          ? `游戏完成，获得 ${latest?.gained ?? gained} 积分！`
          : '今天已经玩过这个游戏啦，明天再来挑战！',
    });
  }
  const balance = await getChildPoints(user.id);
  return NextResponse.json({
    ok: true,
    runId: run.id,
    gameId: run.gameId,
    score,
    correct: verified.correct,
    total: verified.total,
    gained,
    balance,
    message:
      gained > 0 ? `游戏完成，获得 ${gained} 积分！` : '今天已经玩过这个游戏啦，明天再来挑战！',
  });
}
