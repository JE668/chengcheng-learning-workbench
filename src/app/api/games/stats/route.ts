import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildId } from '@/lib/db';
import { bondTotalsToXp } from '@/lib/game-progress';
import { getBondTotals, getGameStats, getRecentScores } from '@/lib/repo/game-runs';

export const dynamic = 'force-dynamic';

/**
 * GET /api/games/stats —— 本孩子在游戏里的三份记忆，全部由 game_runs 台账派生：
 *   stats  : 每个游戏的局数 / 最高分 / 最高档位（冒险地图的星星与解锁）
 *   recent : 每个游戏最近 5 局的得分（结算页「最近五次成绩」）
 *   bond   : 每只镇守萌可的默契值（跨游戏累计，按 mokoKey 归并）
 *
 * 客户端拿它覆盖 localStorage 里的缓存，于是换设备 / 清缓存后星星、复盘条、
 * 默契等级都还在。口径与家长看板（game-report）同表同条件（settled 且本娃）。
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = user.role === 'child' ? user.id : await getChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
  const [stats, recent, bondTotals] = await Promise.all([
    getGameStats(childId),
    getRecentScores(childId),
    getBondTotals(childId),
  ]);
  return NextResponse.json({ stats, recent, bond: bondTotalsToXp(bondTotals) });
}
