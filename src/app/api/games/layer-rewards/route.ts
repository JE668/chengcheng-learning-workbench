import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildId } from '@/lib/db';
import { getCastleState } from '@/lib/castle';
import { LAYER_REWARDS, layerRewardStatuses } from '@/lib/adventure-rewards';
import { layerStatuses } from '@/lib/adventure-map';
import { getGameStats } from '@/lib/repo/game-runs';
import { claimLayerRewardRow, getClaimedLayerRewards } from '@/lib/repo/layer-rewards';

export const dynamic = 'force-dynamic';

/**
 * GET /api/games/layer-rewards  —— 本孩子已领的层奖励 id 列表。
 * POST /api/games/layer-rewards —— 领一枚（body: { layerId }）。
 *
 * 达标判定放在服务端：繁荣度来自 castle 状态、通关数来自 game_runs 台账，
 * 客户端只能提交 layerId，改不了「我这一层通关了几关」。
 * 重复领取返回 200 + duplicate:true，而不是报错 —— 孩子连点两下不该看到红字。
 */

/** 取当前请求对应的孩子；未登录 / 家长没孩子时直接给出错误响应。 */
async function resolveChild(): Promise<{ childId: number } | { error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: '未登录' }, { status: 401 }) };
  const childId = user.role === 'child' ? user.id : await getChildId(user);
  if (!childId) return { error: NextResponse.json({ error: '没有孩子账号' }, { status: 404 }) };
  return { childId };
}

export async function GET() {
  const resolved = await resolveChild();
  if ('error' in resolved) return resolved.error;
  const claimed = await getClaimedLayerRewards(resolved.childId);
  return NextResponse.json({ claimed });
}

export async function POST(req: NextRequest) {
  const resolved = await resolveChild();
  if ('error' in resolved) return resolved.error;
  const childId = resolved.childId;

  let layerId = '';
  try {
    const body: unknown = await req.json();
    const raw = (body as { layerId?: unknown } | null)?.layerId;
    layerId = typeof raw === 'string' ? raw : '';
  } catch {
    return NextResponse.json({ error: '请求体不是 JSON' }, { status: 400 });
  }
  if (!Object.prototype.hasOwnProperty.call(LAYER_REWARDS, layerId)) {
    return NextResponse.json({ error: '未知的层奖励' }, { status: 400 });
  }

  const [stats, castle] = await Promise.all([getGameStats(childId), getCastleState(childId)]);
  const prosperity = Number((castle as { prosperity?: unknown } | null)?.prosperity) || 0;
  const reward = layerRewardStatuses(layerStatuses(stats, prosperity), []).find(
    (r) => r.id === layerId
  );
  if (!reward || !reward.claimable) {
    return NextResponse.json({ error: '这一层的奖励还没达标' }, { status: 409 });
  }

  const first = await claimLayerRewardRow(childId, layerId);
  return NextResponse.json({ ok: true, claimed: layerId, duplicate: !first });
}
