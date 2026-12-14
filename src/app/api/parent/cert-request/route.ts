import { NextRequest, NextResponse } from 'next/server';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import { getChildId } from '@/lib/db';
import { setCertRequestStatus } from '@/lib/repo/family';

// 家长端：审批奖状申请（通过/拒绝）
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent')
    return NextResponse.json({ error: '无权限' }, { status: 403 });

  const childId = (await getChildId(user)) ?? 0;
  const { id, status } = await safeJson(req, {});
  if (!id || (status !== 'approved' && status !== 'rejected')) {
    return NextResponse.json({ error: '参数错误' }, { status: 400 });
  }

  // 仅允许操作当前选中孩子的申请（child_id 收敛，防越权审批别家孩子）
  if ((await setCertRequestStatus(childId, Number(id), status)) === 0) {
    return NextResponse.json({ error: '申请不存在' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, status });
}
