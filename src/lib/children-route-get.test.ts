// @vitest-environment node
/**
 * GET /api/children 的角色口径：
 * - 家长：名下全部孩子（带 username，标出 selected 的当前选中项）——原行为不变；
 * - 孩子：只返回同一家长名下的兄弟姐妹，selected = 自己；不回传别人的登录名。
 * 事故背景：/co-op 孩子端 fetch('/api/children') 曾因 403 永远拿不到兄弟姐妹，
 * 页面恒显示「还没有其他小朋友」，加油与星星币互赠整块功能对孩子不可用。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: null as null | { id: number; role: 'parent' | 'child' } }));
vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn(async () => h.user) }));

import { GET } from '@/app/api/children/route';
import { getDb, ensureSchema } from '@/lib/db';

const PARENT = 8101;
const ME = 8102;
const SIB = 8103;
const OTHER_PARENT = 8104;
const OTHER_CHILD = 8105;
const SOLO = 8106;
const ALL = [PARENT, ME, SIB, OTHER_PARENT, OTHER_CHILD, SOLO];
const db = () => getDb();

async function addUser(
  id: number,
  username: string,
  role: 'parent' | 'child',
  name: string,
  parentId: number | null
) {
  await db().execute({
    sql: 'INSERT INTO users (id, username, password_hash, role, display_name, parent_id) VALUES (?, ?, ?, ?, ?, ?)',
    args: [id, username, 'x', role, name, parentId],
  });
}

beforeEach(async () => {
  await ensureSchema();
  h.user = null;
  // 家长 selected_child_id 也引用孩子 → 先清空，再按 id 倒序删（先孩子后家长）。
  await db().execute({
    sql: 'UPDATE users SET selected_child_id = NULL WHERE id = ?',
    args: [PARENT],
  });
  for (const id of [...ALL].sort((a, b) => b - a)) {
    await db().execute({ sql: 'DELETE FROM users WHERE id = ?', args: [id] });
  }
  await addUser(PARENT, 'get-p', 'parent', '家长', null);
  await addUser(ME, 'get-me', 'child', '小橙', PARENT);
  await addUser(SIB, 'get-sib', 'child', '小柚', PARENT);
  await addUser(OTHER_PARENT, 'get-op', 'parent', '别家家长', null);
  await addUser(OTHER_CHILD, 'get-oc', 'child', '别家孩子', OTHER_PARENT);
  await addUser(SOLO, 'get-solo', 'child', '独苗', null);
  await db().execute({
    sql: 'UPDATE users SET selected_child_id = ? WHERE id = ?',
    args: [SIB, PARENT],
  });
});

describe('GET /api/children · 孩子视角', () => {
  it('返回同家庭的自己 + 兄弟姐妹，selected 只标自己，不泄露别家 / 登录名', async () => {
    h.user = { id: ME, role: 'child' };
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.selectedId).toBe(ME);
    expect(data.children.map((c: { id: number }) => c.id)).toEqual([ME, SIB]);
    expect(data.children.find((c: { id: number }) => c.id === ME)).toMatchObject({
      name: '小橙',
      selected: true,
      username: '',
    });
    expect(data.children.find((c: { id: number }) => c.id === SIB)).toMatchObject({
      name: '小柚',
      selected: false,
      username: '',
    });
    expect(data.children.some((c: { id: number }) => c.id === OTHER_CHILD)).toBe(false);
  });

  it('没有家长的孤儿账号：200 + 空列表（不 403、不 500）', async () => {
    h.user = { id: SOLO, role: 'child' };
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await res.json()).children).toEqual([]);
  });
});

describe('GET /api/children · 家长视角与未登录', () => {
  it('家长仍拿到名下全部孩子（含 username，selected = 选中的那个）', async () => {
    h.user = { id: PARENT, role: 'parent' };
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.selectedId).toBe(SIB);
    expect(data.children.map((c: { id: number }) => c.id)).toEqual([ME, SIB]);
    expect(data.children.find((c: { id: number }) => c.id === SIB)).toMatchObject({
      username: 'get-sib',
      selected: true,
    });
    expect(data.children.find((c: { id: number }) => c.id === ME)).toMatchObject({
      username: 'get-me',
      selected: false,
    });
  });

  it('未登录 401', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });
});
