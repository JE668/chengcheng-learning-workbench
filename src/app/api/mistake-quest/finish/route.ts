import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildPoints } from '@/lib/db';
import { safeJson } from '@/lib/safe-json';
import { dateStr } from '@/lib/date';
import { MISTAKE_QUEST_GAME_ID, verifyMistakeQuest } from '@/lib/mistake-quest';
import { getGameRun, settleGameRun } from '@/lib/repo/game-runs';
import { getMistakeQuestSnapshot, parseQuestActions } from '@/lib/repo/mistake-quest';
import { claimDailyGameCompletion } from '@/lib/repo/tasks';

export const dynamic = 'force-dynamic';

/**
 * 错题闯关交卷：只收 runId，分数由服务端用开局快照题目 + 逐题记下的作答流水重放算出；
 * 客户端上报的任何 score 一律忽略。已结算的局幂等回存档；同日再闯 gained=0。
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const body = await safeJson<{ runId?: unknown }>(req, {});
  const runId = typeof body.runId === 'string' ? body.runId : '';
  if (!runId) return NextResponse.json({ error: '缺少 runId' }, { status: 400 });
  const run = await getGameRun(runId);
  if (!run || run.childId !== user.id || run.gameId !== MISTAKE_QUEST_GAME_ID) {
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
  const questions = await getMistakeQuestSnapshot(runId);
  if (!questions) return NextResponse.json({ error: '对局不存在' }, { status: 404 });
  const actions = parseQuestActions(run.actions);
  const verified = verifyMistakeQuest(questions, actions);
  if (!verified) {
    return NextResponse.json({ error: '对局数据校验未通过，本局成绩未入账' }, { status: 400 });
  }
  const score = verified.score;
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
