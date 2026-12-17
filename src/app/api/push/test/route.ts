import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { isPushConfigured } from '@/lib/push-notifications';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { getPushSubscriptionsForChild } from '@/lib/repo/infra';
import { serverLog } from '@/lib/server-log';

// 这是「让服务器主动向订阅地址发请求」的动作，必须限流，避免被当作探测工具刷。
const TEST_PUSH_LIMIT = { windowSeconds: 60, maxRequests: 3 };

export async function POST(req: NextRequest) {
  try {
    const limit = rateLimit('push-test:' + getClientIp(req), TEST_PUSH_LIMIT);
    if (!limit.ok) {
      return NextResponse.json(
        { error: '请求太频繁，请 ' + limit.retryAfter + ' 秒后再试' },
        { status: 429 }
      );
    }

    // 先鉴权再看配置：未登录的探测请求不该知道「服务端有没有配 VAPID」。
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (!isPushConfigured) {
      return NextResponse.json(
        { error: '服务端未配置 Web Push（VAPID 密钥缺失）' },
        { status: 503 }
      );
    }

    const childId = await resolveChildId(user);
    if (!childId) {
      return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
    }

    const rows = await getPushSubscriptionsForChild(childId);

    const subscriptions = rows.map((row) => ({
      endpoint: String(row.endpoint),
      expirationTime: null,
      keys: {
        p256dh: String(row.p256dh),
        auth: String(row.auth),
      },
    }));

    if (subscriptions.length === 0) {
      return NextResponse.json({ error: '没有可用的推送订阅' }, { status: 404 });
    }

    const { sendPushNotification } = await import('@/lib/push-notifications');

    const results = await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await sendPushNotification(sub, {
            title: '🧪 测试通知',
            body: '这是一条测试推送通知，说明推送功能正常工作！',
            icon: '/icon-192.png',
            data: { type: 'test' },
          });
          return { success: true };
        } catch (error) {
          return { success: false, error: error instanceof Error ? error.message : String(error) };
        }
      })
    );

    const success = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    return NextResponse.json({
      ok: true,
      sent: success,
      failed,
      total: subscriptions.length,
    });
  } catch (error) {
    serverLog.error('api.push.test_failed', { route: '/api/push/test', err: error });
    return NextResponse.json({ error: '发送测试推送失败' }, { status: 500 });
  }
}
