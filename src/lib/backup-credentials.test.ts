// @vitest-environment node
/**
 * 备份/恢复的凭据安全回归测试（对应全量审查发现的 S-1）。
 *
 * 目的：证明**导出的备份文件不含任何密码哈希**，且恢复后账号仍可登录。
 *
 * 背景（真实缺陷）：
 *   `GET /api/backup` 原先对 users 表执行 `SELECT *`，把 `password_hash`
 *   （bcrypt 串）一并写进明文 JSON 导出文件。备份文件会落到用户磁盘 /
 *   微信 / 网盘，一旦外泄等同交出全部账号凭据 —— 而 schema 种子里的
 *   默认口令（parent / 12345678）本就是弱口令，cost=10 离线爆破分钟级。
 *
 * 修复：导出走列白名单（剔除 password_hash）；导入侧在 DELETE 前抓取
 * 现有哈希并按 id 回填，保证恢复后账号照常可登录。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';

vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () => ({
    id: 8001,
    username: 'backup-parent',
    role: 'parent',
    displayName: '家长',
  })),
  verifyPassword: vi.fn(() => true),
  resolveChildId: vi.fn(async () => 8002),
  requireParent: vi.fn(() => null),
  requireChild: vi.fn((u: unknown) => u),
}));

import { getDb, ensureSchema } from '@/lib/db';
import { GET as backupGETImpl, POST as backupPOST } from '@/app/api/backup/route';

const PARENT_ID = 8001;
const CHILD_ID = 8002;
const PARENT_PLAIN = 'parent-test-pass';

function req(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new Request('http://localhost/api/backup', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

async function seedUsers() {
  await getDb().execute({
    sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name)
          VALUES (?, 'bk-parent', ?, 'parent', '家长')`,
    args: [PARENT_ID, bcrypt.hashSync(PARENT_PLAIN, 10)],
  });
  await getDb().execute({
    sql: `INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name, parent_id)
          VALUES (?, 'bk-child', ?, 'child', '娃', ?)`,
    args: [CHILD_ID, bcrypt.hashSync('child-pass', 10), PARENT_ID],
  });
}

/**
 * GET 现在带家长密码闸（2026-11-28），需构造带 ?password= 的请求。
 * verifyPassword 已在顶部 mock 为 () => true，所以任意密码都能过闸。
 */
function backupGET() {
  return backupGETImpl(
    new Request('http://localhost/api/backup?password=x') as unknown as NextRequest
  );
}

describe('备份导出 · 凭据不外泄（S-1 回归）', () => {
  beforeAll(async () => {
    await ensureSchema();
    await seedUsers();
  });

  it('导出结果不含 password_hash 字段（修复前必然失败）', async () => {
    const res = await backupGET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, Record<string, unknown>[]>;
    const users = json.users;
    expect(Array.isArray(users)).toBe(true);
    expect(users.length).toBeGreaterThan(0);
    users.forEach((u) => {
      expect(
        Object.keys(u),
        `导出的用户行泄露了 password_hash: ${Object.keys(u).join(',')}`
      ).not.toContain('password_hash');
    });
  });

  it('导出的整个 JSON 字符串里不含 bcrypt 哈希特征', async () => {
    const res = await backupGET();
    const text = await res.text();
    // bcrypt 串固定以 $2a$/$2b$/$2y$ 开头
    expect(text, '导出内容中出现 bcrypt 哈希').not.toMatch(/\$2[aby]\$\d\d\$/);
  });

  /**
   * 登录凭据不能随备份流动（回归：sessions 曾被列在 EXPORT_TABLES 里）。
   *
   * sessions 每行是 { token, user_id, created_at }，token 是 7 天内可直接使用的
   * 免密凭据；备份是家长直接发微信/网盘的东西，等同于公开全家登录态。
   * 这里断言的是「键根本不存在」，比断言「值为空」更严格 —— 万一有人日后
   * 把它加回来并顺手做了脱敏，这条会立刻失败。
   */
  it('导出结果不含 sessions 表（修复前必然失败）', async () => {
    const res = await backupGET();
    const json = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(json), '导出结果泄露了 sessions 表（内含有效登录 token）').not.toContain(
      'sessions'
    );
  });

  it('导出内容里不含任何会话 token 字样', async () => {
    await getDb().execute({
      sql: "INSERT OR REPLACE INTO sessions (token, user_id, created_at) VALUES ('deadbeef-secret-token', ?, datetime('now'))",
      args: [PARENT_ID],
    });
    const res = await backupGET();
    const text = await res.text();
    expect(text, '导出内容中出现了会话 token').not.toContain('deadbeef-secret-token');
    await getDb().execute({
      sql: "DELETE FROM sessions WHERE token = 'deadbeef-secret-token'",
      args: [],
    });
  });

  it('仍保留恢复所需的非敏感列（用户名/角色不能被误删）', async () => {
    const res = await backupGET();
    const json = (await res.json()) as Record<string, Record<string, unknown>[]>;
    const row = json.users.find((u) => u.id === CHILD_ID);
    expect(row).toBeDefined();
    expect(row!.username).toBe('bk-child');
    expect(row!.role).toBe('child');
    expect(row!.parent_id).toBe(PARENT_ID);
  });
});

describe('备份恢复 · 密码回填（防止恢复后无法登录）', () => {
  beforeEach(async () => {
    await seedUsers();
  });

  it('导入不含哈希的备份后，原密码依然可用', async () => {
    // 先用「不含 password_hash」的备份数据导入（模拟 GET 导出的真实产物）
    const backup = {
      data: {
        users: [
          {
            id: PARENT_ID,
            username: 'bk-parent',
            role: 'parent',
            display_name: '家长',
            parent_id: null,
          },
          {
            id: CHILD_ID,
            username: 'bk-child',
            role: 'child',
            display_name: '娃',
            parent_id: PARENT_ID,
          },
        ],
      },
      password: PARENT_PLAIN,
    };
    const res = await backupPOST(req(backup));
    expect(res.status).toBe(200);

    // 关键断言：恢复后家长原密码仍能通过校验（哈希被正确回填，而非清空/占位）
    const row = await getDb().execute({
      sql: 'SELECT password_hash FROM users WHERE id = ?',
      args: [PARENT_ID],
    });
    const restored = String(row.rows[0]?.password_hash ?? '');
    expect(restored).not.toBe('');
    expect(bcrypt.compareSync(PARENT_PLAIN, restored), '恢复后原密码应仍然有效').toBe(true);
  });

  it('备份里出现本机不存在的账号 id：整份备份 422，不新增账号、不动现有数据', async () => {
    // 2026-12-15：导入曾允许带任意 users 行并给未知 id 塞占位哈希 —— 等于借备份
    // 通道新增账号（甚至 role=parent 的家长号）。现在只接受本机已存在的 id。
    await getDb().execute({
      sql: "UPDATE users SET display_name = '原始名字' WHERE id = ?",
      args: [PARENT_ID],
    });
    const backup = {
      data: {
        users: [
          {
            id: PARENT_ID,
            username: 'bk-parent',
            role: 'parent',
            display_name: '被改了',
            parent_id: null,
          },
          { id: 99999, username: 'ghost', role: 'child', display_name: '幽灵', parent_id: null },
        ],
      },
      password: PARENT_PLAIN,
    };
    const res = await backupPOST(req(backup));
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error?: string };
    expect(String(body.error ?? '')).toContain('不存在的账号');
    expect(String(body.error ?? '')).toContain('99999');

    const ghost = await getDb().execute({
      sql: 'SELECT id FROM users WHERE id = ?',
      args: [99999],
    });
    expect(ghost.rows.length, '不存在的账号不应被备份创建').toBe(0);
    const parent = await getDb().execute({
      sql: 'SELECT display_name FROM users WHERE id = ?',
      args: [PARENT_ID],
    });
    expect(String(parent.rows[0]?.display_name ?? ''), '422 时不应改动现有数据').toBe('原始名字');
  });

  it('备份不能改已有账号的用户名 / 角色 / 上级：身份列以当前库为准', async () => {
    const backup = {
      data: {
        users: [
          {
            id: PARENT_ID,
            username: 'bk-parent',
            role: 'parent',
            display_name: '家长',
            parent_id: null,
          },
          {
            id: CHILD_ID,
            username: 'hacked',
            role: 'parent',
            display_name: '新展示名',
            parent_id: null,
          },
        ],
      },
      password: PARENT_PLAIN,
    };
    const res = await backupPOST(req(backup));
    expect(res.status).toBe(200);

    const row = await getDb().execute({
      sql: 'SELECT username, role, parent_id, display_name, password_hash FROM users WHERE id = ?',
      args: [CHILD_ID],
    });
    const r = row.rows[0] as Record<string, unknown>;
    expect(r.username).toBe('bk-child');
    expect(r.role, '备份不能把孩子提权成家长').toBe('child');
    expect(Number(r.parent_id)).toBe(PARENT_ID);
    expect(r.display_name).toBe('新展示名');
    expect(bcrypt.compareSync('child-pass', String(r.password_hash ?? ''))).toBe(true);
  });
});
