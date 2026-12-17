import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, verifyPassword } from '@/lib/auth';
import { getChildrenOfParent } from '@/lib/users';
import { rateLimit } from '@/lib/rate-limit';
import { CHILD_TABLES } from '@/lib/child-tables';
import {
  clearChildCertPref,
  deleteChildTableRows,
  getPasswordHash,
  runFamilyTransaction,
} from '@/lib/repo/family';
import { serverLog } from '@/lib/server-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 密码校验限流：防止拿家长账号在线猜密码（每家长 5 次/分钟）。 */
const RESET_LIMIT = { windowSeconds: 60, maxRequests: 5 };

/**
 * 还原出厂设置：清空「当前家长名下所有孩子」的学习数据，保留账号。
 * 用于正式给孩子使用前清掉测试数据。需输入家长密码确认。
 *
 * 要清哪些表不在本文件维护：清单是 src/lib/child-tables.ts，与备份/导出共用同一份
 * 口径（此前两边各写一份，backup 用 readFileSync 读本文件源码 —— 生产环境必然 ENOENT）。
 * 漏表由 src/lib/reset-child-tables-guard.test.ts 机械拦截。
 */

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'parent') {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const limit = rateLimit('parent-reset:' + user.id, RESET_LIMIT);
    if (!limit.ok) {
      return NextResponse.json(
        { error: '尝试过于频繁，请 ' + limit.retryAfter + ' 秒后再试' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({ password: '' }));
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password) {
      return NextResponse.json({ error: '请输入家长密码' }, { status: 400 });
    }

    const hash = await getPasswordHash(user.id);
    if (!verifyPassword(password, hash)) {
      return NextResponse.json({ error: '家长密码错误' }, { status: 401 });
    }

    const children = await getChildrenOfParent(user.id);
    const childIds = children.map((c) => c.id);
    if (childIds.length) {
      // 整批放进**一个事务**：要么全部清空，要么什么都不动。
      // 原先是逐条 try/catch 吞掉异常，中途失败会留下「清了一半」的残缺状态。
      // 仍然容忍「表不存在」——旧库缺表属正常情况，跳过即可（本来也没数据要删）；
      // 其它错误一律上抛并 ROLLBACK。
      await runFamilyTransaction(async () => {
        for (const id of childIds) {
          for (const t of CHILD_TABLES) {
            try {
              await deleteChildTableRows(id, t);
            } catch (e) {
              const m = e instanceof Error ? e.message : String(e);
              if (!/no such table/i.test(m)) throw e;
              serverLog.warn('api.parent_reset.skip_missing_table', {
                route: '/api/parent/reset',
                table: t,
              });
            }
          }
          await clearChildCertPref(id);
        }
        return { commit: true, value: undefined };
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    // 细节只写日志：原先把原始异常字符串回传客户端，会泄露内部表名/驱动信息
    serverLog.error('api.parent_reset.failed', { route: '/api/parent/reset', err: e });
    return NextResponse.json({ error: '还原失败，请稍后重试或查看容器日志' }, { status: 500 });
  }
}
