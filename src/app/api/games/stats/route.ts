import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildId } from '@/lib/db';
import { getGameStats } from '@/lib/repo/game-runs';

export const dynamic = 'force-dynamic';

/**
 * GET /api/games/stats —— 本孩子每个游戏的一生态度：局数 / 最高分 / 最高档位。
 *
 * 客户端（冒险地图、GameShell）拿它覆盖 localStorage 里的缓存，
 * 于是换设备 / 清缓存后星星与解锁都还在。口径与家长看板同表同条件。
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = user.role === 'child' ? user.id : await getChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
  const stats = await getGameStats(childId);
  return NextResponse.json({ stats });
}
