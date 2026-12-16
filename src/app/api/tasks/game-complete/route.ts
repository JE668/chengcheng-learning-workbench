import { NextRequest, NextResponse } from 'next/server';
import { getChildPoints } from '@/lib/db';
import { claimDailyGameCompletion } from '@/lib/repo/tasks';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import { dateStr } from '@/lib/date';
import { MISTAKE_QUEST_GAME_ID } from '@/lib/mistake-quest';

/**
 * 遗留通道：只接受「错题闯关」（/study/mistake-quest）。
 *
 * 16 个 /games 小游戏已改走服务端权威判分：
 *   POST /api/games/run（领种子）→ POST /api/games/run/finish（交作答流水，服务端重放算分）。
 * 这条路由不再接受它们的 gameId —— 否则改一改 POST 的 score 就能绕开重放校验。
 *
 * 错题闯关的题目来自 GET /api/mistakes（到期错题），仍走上报制；
 * 保留 500 上限钳制与「同一孩子同一游戏每天只入账一次」的既有口径。
 */
const KNOWN_GAME_IDS = new Set([MISTAKE_QUEST_GAME_ID]);

const MAX_GAME_SCORE = 500;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const { gameId, score } = await safeJson(req, {});
  if (typeof gameId !== 'string' || !KNOWN_GAME_IDS.has(gameId)) {
    return NextResponse.json({ error: '未知的游戏标识' }, { status: 400 });
  }

  const rawScore = Math.floor(Number(score));
  if (!Number.isFinite(rawScore) || rawScore < 0) {
    return NextResponse.json({ error: '无效的分数' }, { status: 400 });
  }
  if (rawScore > MAX_GAME_SCORE) {
    console.warn(
      '[game-complete] 分数超出上限已截断：gameId=' +
        gameId +
        ' childId=' +
        user.id +
        ' 上报=' +
        rawScore
    );
  }
  const points = Math.min(rawScore, MAX_GAME_SCORE);

  // 防重放刷分：同一孩子同一游戏当天只计分一次。
  // 日期口径（UTC created_at 折算本地日）见 repo/tasks.claimDailyGameCompletion。
  const affected = await claimDailyGameCompletion(user.id, points, String(gameId), dateStr());
  if (affected === 0) {
    return NextResponse.json({ error: '今天已经玩过这个游戏啦，明天再来挑战！' }, { status: 409 });
  }
  const balance = await getChildPoints(user.id);
  return NextResponse.json({
    ok: true,
    gained: points,
    balance,
    message: `游戏完成，获得 ${points} 积分！`,
  });
}
