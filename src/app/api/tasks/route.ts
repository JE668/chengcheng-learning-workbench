import { NextRequest, NextResponse } from 'next/server';
import {
  getVisibleTasksForChild,
  getTasksForParent,
  getCompletedTaskIds,
  isOwnChild,
  createTask,
} from '@/lib/repo/tasks';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import {
  parseTaskPoints,
  parseTaskTitle,
  parseTaskSubject,
  MIN_TASK_POINTS,
  MAX_TASK_POINTS,
} from '@/lib/tasks-validation';

/**
 * 任务指派（多娃归属，迁移 v19）：
 * - assigned_to = NULL → 全家任务（存量语义，谁都能做）
 * - assigned_to = 孩子 id → 只有该孩子可见/可做
 * 家长 GET 看全部（带 assignedTo 字段）；孩子 GET 只看「NULL 或自己」。
 * SQL 与归属口径见 src/lib/repo/tasks.ts。
 */

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const subject = req.nextUrl.searchParams.get('subject');
  if (user.role === 'child') {
    const myParent = user.familyRoot ?? user.id;
    const [tasksRes, done] = await Promise.all([
      getVisibleTasksForChild(user.id, myParent, subject),
      getCompletedTaskIds(user.id),
    ]);
    const tasks = tasksRes.map((r) => ({
      id: Number(r.id),
      title: String(r.title),
      subject: String(r.subject),
      description: String(r.description || ''),
      points: Number(r.points),
      createdBy: Number(r.created_by),
      assignedTo: r.assigned_to == null ? null : Number(r.assigned_to),
      createdAt: String(r.created_at),
      completed: done.has(Number(r.id)),
    }));
    return NextResponse.json({ tasks });
  }
  // 家长只列自己名下的任务（同家庭收敛，与 child GET 同口径）
  const all = await getTasksForParent(user.id);
  const tasks = all.map((r) => ({
    ...r,
    assigned_to: r.assigned_to == null ? null : Number(r.assigned_to),
  }));
  return NextResponse.json({ tasks });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const { title, subject, description, points, assignedTo } = await safeJson<{
    title?: unknown;
    subject?: unknown;
    description?: string;
    points?: unknown;
    assignedTo?: unknown;
  }>(req, {});
  // 未传积分用默认值；传了但非法则拒绝（校验口径见 lib/tasks-validation.ts）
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
  // 指派校验：assignedTo 必须是**自己名下的孩子**，不接受任意 id（防越权指派/IDOR）。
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
  await createTask({
    title: parsedTitle,
    subject: parsedSubject,
    description: description || '',
    points: parsedPoints,
    createdBy: user.id,
    assignedTo: assigned,
  });
  return NextResponse.json({ ok: true });
}
