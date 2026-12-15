import { NextResponse } from 'next/server';
import { isTaskOwnedByParent, isOwnChild, updateTask, deleteTaskCascade } from '@/lib/repo/tasks';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import {
  parseTaskPoints,
  parseTaskSubject,
  parseTaskTitle,
  MIN_TASK_POINTS,
  MAX_TASK_POINTS,
} from '@/lib/tasks-validation';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Next 15：路由 params 是 Promise，必须先 await
  const { id: idStr } = await params;
  const id = Number(idStr);
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  // 越权防护：只能改自己创建的任务
  if (!(await isTaskOwnedByParent(id, user.id)))
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const { title, subject, description, points, assignedTo } = await safeJson<{
    title?: unknown;
    subject?: unknown;
    description?: string;
    points?: unknown;
    assignedTo?: unknown;
  }>(req, {});
  // 与 POST 共用同一套校验（lib/tasks-validation.ts），杜绝两处分叉
  const parsedPoints = parseTaskPoints(points);
  if (parsedPoints === null) {
    return NextResponse.json(
      { error: `积分必须是 ${MIN_TASK_POINTS}-${MAX_TASK_POINTS} 的整数` },
      { status: 400 }
    );
  }
  const parsedTitle = parseTaskTitle(title);
  if (parsedTitle === null) {
    return NextResponse.json({ error: '请输入任务名称' }, { status: 400 });
  }
  const parsedSubject = parseTaskSubject(subject);
  if (parsedSubject === null) {
    return NextResponse.json({ error: '学科必须是语文/数学/英语' }, { status: 400 });
  }
  // 指派校验：与 POST 同口径——只能指派给自己名下的孩子（防 IDOR）。
  let assigned: number | null = null;
  if (assignedTo !== undefined && assignedTo !== null && assignedTo !== '') {
    const cid = Number(assignedTo);
    if (!Number.isInteger(cid) || cid <= 0) {
      return NextResponse.json({ error: '指派对象无效' }, { status: 400 });
    }
    if (!(await isOwnChild(user.id, cid))) {
      return NextResponse.json({ error: '只能指派给自己的小孩' }, { status: 400 });
    }
    assigned = cid;
  }
  await updateTask({
    taskId: id,
    title: parsedTitle,
    subject: parsedSubject,
    description: description || '',
    points: parsedPoints,
    assignedTo: assigned,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: idStr } = await params;
  const id = Number(idStr);
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  // 越权防护：只能删自己创建的任务
  if (!(await isTaskOwnedByParent(id, user.id)))
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  // 先清完成记录再删任务，两条写同一事务（理由见 repo/tasks.deleteTaskCascade）
  await deleteTaskCascade(id);
  return NextResponse.json({ ok: true });
}
