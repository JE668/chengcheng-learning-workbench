import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getChildrenOfParent, getSelectedChildId } from '@/lib/db';
import {
  countChildrenOfParent,
  isUsernameTaken,
  createChildUser,
  getParentIdOfChild,
} from '@/lib/repo/family';
import bcrypt from 'bcryptjs';
import { rateLimit } from '@/lib/rate-limit';
import {
  parseUsername,
  parseDisplayName,
  parsePassword,
  MIN_CHILD_PASSWORD,
  MAX_CHILD_PASSWORD,
} from '@/lib/children-validation';

export const dynamic = 'force-dynamic';

// 列出孩子：家长看名下全部孩子（标出当前选中项）；
// 孩子看同家庭的兄弟姐妹（标出「我」）。
// 孩子端「萌可帮帮忙」/co-op 依赖这份列表做加油与星星币互赠 ——
// 之前这里只放行 parent，孩子拿到 403 后页面永远显示「还没有其他小朋友」。
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });

  if (user.role === 'child') {
    // 只返回同一家长名下的孩子（不跨家庭），selected 标记自己；
    // 不回传兄弟姐妹的登录名（孩子端页面用不到 username）。
    const parentId = await getParentIdOfChild(user.id);
    const siblings = parentId ? await getChildrenOfParent(parentId) : [];
    return NextResponse.json({
      children: siblings.map((c) => ({
        id: c.id,
        name: c.displayName,
        username: '',
        selected: c.id === user.id,
      })),
      selectedId: user.id,
    });
  }

  if (user.role !== 'parent') return NextResponse.json({ error: '无权限' }, { status: 403 });
  const children = await getChildrenOfParent(user.id);
  const selectedId = await getSelectedChildId(user.id);
  return NextResponse.json({
    children: children.map((c) => ({
      id: c.id,
      name: c.displayName,
      username: c.username,
      selected: c.id === selectedId,
    })),
    selectedId,
  });
}

// 新增一个孩子（归属当前家长）
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent')
    return NextResponse.json({ error: '无权限' }, { status: 403 });

  // 创建账号是高价值操作（可批量建弱口令账号供后续撞库），
  // 必须限流。对比 login（IP+账号双重）、parent/reset（每家长 5 次/分），
  // 本路由原先**完全没有限流**，是鉴权路由里唯一的缺口。
  const limit = rateLimit(`child-create:${user.id}`, { windowSeconds: 300, maxRequests: 5 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: `创建过于频繁，请 ${limit.retryAfter} 秒后再试` },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  // 入参校验口径见 lib/children-validation.ts（用户名白名单 / 密码强度 / 昵称长度）
  const username = parseUsername(body.username);
  const displayName = parseDisplayName(body.displayName);
  const password = parsePassword(body.password);
  if (!username) {
    return NextResponse.json(
      { error: '用户名只能是字母、数字、下划线或中文（1~20 位）' },
      { status: 400 }
    );
  }
  if (!displayName) {
    return NextResponse.json({ error: '请填写有效的昵称（不超过 20 字）' }, { status: 400 });
  }
  if (password === null) {
    return NextResponse.json(
      { error: `密码需为 ${MIN_CHILD_PASSWORD}-${MAX_CHILD_PASSWORD} 位` },
      { status: 400 }
    );
  }

  const MAX_CHILDREN = 5;
  if ((await countChildrenOfParent(user.id)) >= MAX_CHILDREN) {
    return NextResponse.json({ error: `最多添加 ${MAX_CHILDREN} 个孩子` }, { status: 400 });
  }
  if (await isUsernameTaken(username)) {
    return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
  }

  try {
    await createChildUser({
      username,
      passwordHash: bcrypt.hashSync(password, 10),
      displayName,
      parentId: user.id,
    });
  } catch (e) {
    // 查重与 INSERT 非原子：并发同名第二个请求会撞 UNIQUE 约束——
    // 回 409「已存在」而不是裸 500。
    if (e instanceof Error && /UNIQUE/i.test(e.message)) {
      return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
    }
    throw e;
  }
  const children = await getChildrenOfParent(user.id);
  return NextResponse.json({
    ok: true,
    children: children.map((c) => ({ id: c.id, name: c.displayName, username: c.username })),
  });
}
