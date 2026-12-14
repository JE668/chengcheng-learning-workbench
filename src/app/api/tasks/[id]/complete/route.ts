import { NextResponse } from 'next/server';
import { getTaskById, claimTaskCompletion } from '@/lib/repo/tasks';
import { getChildPoints } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const taskId = Number(id);
  // ⚠️ 必须挡住非有限数值。`Number('abc')` 得到 NaN、`Number('1e999')` 得到
  // Infinity，直接当 SQL 参数会抛
  // `RangeError: Only finite numbers (not Infinity or NaN) can be passed as
  // arguments` —— 路由整体 500，而不是干净地返回 404。
  // 顺带排除非正整数（0 / 负数 / 小数都不是合法主键）。
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return NextResponse.json({ error: '任务不存在' }, { status: 404 });
  }
  const task = await getTaskById(taskId);
  if (!task.length) return NextResponse.json({ error: '任务不存在' }, { status: 404 });

  // 多娃归属校验（迁移 v19）：指派给别的孩子的任务不能领分。
  // assigned_to 为 NULL 是全家任务，但仅限**本家庭**的全家任务——
  // 家庭维度 = created_by（任务一律由家长创建，created_by 即家长 id）。
  // 原实现缺这层校验时，别家家长创建的全家任务（assigned_to=NULL）
  // 任何孩子都能完成并领分（第五轮审查 2026-11-12 记录在案）。
  const assignedTo = task[0].assigned_to;
  if (assignedTo != null && Number(assignedTo) !== user.id) {
    return NextResponse.json({ error: '这个任务不是指派给你的哦' }, { status: 403 });
  }
  if (Number(task[0].created_by) !== (user.familyRoot ?? user.id)) {
    return NextResponse.json({ error: '这个任务不属于你的家庭' }, { status: 403 });
  }

  const points = Number(task[0].points);
  // 防重放刷分：同一孩子同一任务只计分一次（原子 INSERT ... WHERE NOT EXISTS）。
  const affected = await claimTaskCompletion(taskId, user.id, points);
  if (affected === 0) {
    return NextResponse.json({ error: '已经领取过该任务积分' }, { status: 409 });
  }
  const balance = await getChildPoints(user.id);
  return NextResponse.json({
    ok: true,
    gained: points,
    balance,
    message: `完成「${task[0].title}」，获得 ${points} 积分！`,
  });
}
