import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { deletePushSubscription } from '@/lib/repo/infra';
import { serverLog } from '@/lib/server-log';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const childId = await resolveChildId(user);
    if (!childId) {
      return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
    }

    const { endpoint } = await req.json();
    if (!endpoint) {
      return NextResponse.json({ error: '缺少 endpoint' }, { status: 400 });
    }

    await deletePushSubscription(childId, endpoint);

    return NextResponse.json({ ok: true });
  } catch (error) {
    serverLog.error('api.push.unsubscribe_failed', { route: '/api/push/unsubscribe', err: error });
    return NextResponse.json({ error: '取消订阅失败' }, { status: 500 });
  }
}
