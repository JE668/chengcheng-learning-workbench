import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { getDb } from '@/lib/db-core';
import { getVapidPublicKey, isPushConfigured } from '@/lib/push-notifications';
import { isSafePushEndpoint } from '@/lib/push-endpoint';

export async function GET() {
  try {
    const publicKey = getVapidPublicKey();
    return NextResponse.json({
      // enabled=false 时前端不要调用 pushManager.subscribe（公钥为空会直接抛错）
      enabled: isPushConfigured,
      publicKey,
    });
  } catch (error) {
    console.error('Failed to get VAPID public key:', error);
    return NextResponse.json({ error: 'Failed to get VAPID public key' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    // 先鉴权再看配置：未登录的请求不该探测「服务端有没有配 VAPID」。
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const childId = await resolveChildId(user);
    if (!childId) {
      return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
    }

    if (!isPushConfigured) {
      return NextResponse.json(
        { error: '服务端未配置 Web Push（VAPID 密钥缺失）' },
        { status: 503 }
      );
    }

    const { subscription } = await req.json();
    const keys = subscription?.keys;
    if (
      !subscription ||
      typeof subscription.endpoint !== 'string' ||
      !keys?.p256dh ||
      !keys?.auth
    ) {
      return NextResponse.json({ error: '无效的订阅信息' }, { status: 400 });
    }
    if (!isSafePushEndpoint(subscription.endpoint)) {
      return NextResponse.json({ error: '无效的推送服务地址' }, { status: 400 });
    }

    // keys 长度/格式校验（2026-11-10 第三轮审查）：此前只要 truthy 就原样入库，
    // 可写任意长度字符串撑库，且后续 sendPushNotification 用它加密必然失败、
    // 白白触发对真实推送网关的无效请求。Web Push 标准值：p256dh 为 65 字节
    // 未压缩 EC 点的 base64url（约 88 字符），auth 为 16 字节的 base64url（约 22 字符）。
    // 上限放宽到 2 倍余量，兼容个别网关的填充差异；base64url 字符集做硬校验。
    const B64URL = /^[A-Za-z0-9_-]+$/;
    const keyOk =
      typeof keys.p256dh === 'string' &&
      keys.p256dh.length <= 176 &&
      B64URL.test(keys.p256dh) &&
      typeof keys.auth === 'string' &&
      keys.auth.length <= 44 &&
      B64URL.test(keys.auth);
    if (!keyOk) {
      return NextResponse.json({ error: '无效的订阅密钥' }, { status: 400 });
    }

    const db = getDb();

    // ⚠️ conflict target 必须与表上真实存在的唯一约束一致。
    // 表定义是 UNIQUE(child_id, endpoint)（migrations 的 create_push_subscriptions_table），
    // 而这里原先写的是 ON CONFLICT(endpoint) —— SQLite 在**准备语句时**就会拒绝：
    //   SQLITE_ERROR: ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint
    // 于是 POST /api/push/subscribe **每次调用都 500**，Web Push 订阅从未成功过。
    // 另外原 SQL 还写了 updated_at = CURRENT_TIMESTAMP，但该表**没有 updated_at 列**
    // （只有 created_at），即便 conflict target 对了也会报 no such column。
    // 现已换成与 UNIQUE(child_id, endpoint) 匹配、且只写存在列的版本。
    await db.execute({
      sql: `INSERT INTO push_subscriptions (child_id, endpoint, p256dh, auth, created_at)
            VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(child_id, endpoint) DO UPDATE SET
              p256dh = excluded.p256dh,
              auth = excluded.auth`,
      args: [childId, subscription.endpoint, keys.p256dh, keys.auth],
    });

    // 发送欢迎通知
    await sendWelcomeNotification(childId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Push subscription error:', error);
    return NextResponse.json({ error: '订阅失败' }, { status: 500 });
  }
}

async function sendWelcomeNotification(childId: number) {
  // 延迟发送，避免阻塞响应
  setTimeout(async () => {
    try {
      const db = getDb();
      const subs = await db.execute({
        sql: 'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE child_id = ?',
        args: [childId],
      });

      const subscriptions = subs.rows.map((row: any) => ({
        endpoint: row.endpoint,
        expirationTime: null,
        keys: {
          p256dh: row.p256dh,
          auth: row.auth,
        },
      }));

      const { sendPushNotification } = await import('@/lib/push-notifications');

      await Promise.all(
        subscriptions.map(async (sub) => {
          await sendPushNotification(sub, {
            title: '🎉 推送通知已开启',
            body: '您将收到学习提醒、奖励通知等重要消息',
            icon: '/icon-192.png',
            data: { type: 'welcome' },
          });
        })
      );
    } catch (error) {
      console.error('Failed to send welcome notification:', error);
    }
  }, 1000);
}
