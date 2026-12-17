import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, verifyPassword } from '@/lib/auth';
import { withWriteLock } from '@/lib/db';
import { CHILD_TABLES } from '@/lib/child-tables';
import {
  beginWriteTransaction,
  commitWriteTransaction,
  createRowInTable,
  deferForeignKeyChecks,
  deleteAllFromTable,
  getAllPasswordHashes,
  getAllRowsFromTable,
  getPasswordHashById,
  getTableColumns,
  getUsersForBackup,
  rollbackWriteTransaction,
} from '@/lib/repo/infra';
import { serverLog } from '@/lib/server-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 需要备份的数据表（全量）。
 *
 * ⚠️ `users` 表的导出走**列白名单**（见 USER_EXPORT_COLUMNS），刻意剔除
 * `password_hash`：导出文件是明文 JSON，会落到用户磁盘、微信、网盘等处。
 * 一旦外泄，等同于交出全部账号的凭据 —— 而 schema 种子里的默认口令
 * （parent / 12345678）本就是弱口令，bcrypt cost=10 离线爆破是分钟级。
 * 备份的用途是恢复**学习数据**，凭据不该跟着流动。
 * 导入侧会保留库里现有的密码哈希（见 restoreUsers），所以恢复后账号照常可登录。
 *
 * ⚠️ **`sessions` 同样刻意不在导出列表里**（与上面同源的理由，且后果更直接）：
 * sessions 每行就是 `{ token, user_id, created_at }`，token 是 7 天内可直接使用的
 * 免密登录凭据。历史上 `sessions` 曾被列在导出表里，而 `79ac3b3` 那次只给 users
 * 加了列白名单、其余表一律 `SELECT *`，于是导出的明文 JSON 里带着**当时全部有效会话**
 * ——备份是家长直接发到微信/网盘的东西，等同于把全家的登录态公开。
 * 现在导出与导入两侧都不含 sessions（见 IMPORT_TABLES 的说明），凭据一律不流动。
 */
// 孩子数据表清单：与「还原出厂设置」共用 src/lib/child-tables.ts 这一份口径。
// 历史教训（第五轮审查 2026-11-12）：这里曾手工维护一份旧清单，漏掉了
// algorithm_progress / algorithm_mistakes / learning_streak / speech_scores /
// study_sessions / coop_challenge_progress / push_subscriptions ——
// 结果「导出→还原出厂→导入」后打卡积分回来了，算法进度/学习时长/推送订阅
// 却永久丢失，且导入侧不 DELETE 这些表，形成半新半旧的混合状态。
//
// ⚠️ 之后为了「自动跟上」改成在这里 readFileSync 读 reset 路由源码、正则解析 ——
// 那是个只在开发环境成立的取巧：webpack 把 import.meta.url 烘成**构建机绝对路径**，
// output:'standalone' 的产物里没有 src/，容器内 readFileSync 必 ENOENT →
// 本模块加载失败 → 家长点「导出备份」永远 500，而 vitest 从源码跑所以全绿。
// 现在就是普通 import，常量进 bundle，两种形态一致。
const EXPORT_TABLES = ['users', 'tasks', ...CHILD_TABLES];
const allowed = new Set(EXPORT_TABLES);

/**
 * users 表导出列白名单（**不含 password_hash**）已搬到 src/lib/repo/infra.ts 的
 * USER_EXPORT_COLUMNS：SQL 与列口径一处维护，绑定/恢复两侧不会走偏。
 */

/**
 * **不恢复 sessions 表**。
 * sessions 里放的是登录 token：如果允许从备份文件写入，就等于允许往库里塞一个
 * 「自己知道的 token」从而长期免密登录（比新增一个家长账号更干净的持久化后门）。
 * 恢复数据后重新登录一次即可，没有必须恢复会话的理由。
 */
const IMPORT_TABLES = EXPORT_TABLES.filter((t) => t !== 'sessions');

/** 导入请求体上限：备份 JSON 可以很大，但不能让单个请求把容器内存吃光。 */
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
/** 单表行数上限：防止构造超大数组撑爆 batch。 */
const MAX_ROWS_PER_TABLE = 20000;

type LimitedBody = { ok: true; value: unknown } | { ok: false; status: number; reason: string };

/**
 * 带大小上限的 JSON 解析。
 * 直接用 req.json() 会先把整个请求体读进内存、没有任何上限 —— 一个超大 POST
 * 就能把容器内存打满。这里按流读取，超限立即中断。
 */
async function readJsonLimited(req: NextRequest, maxBytes: number): Promise<LimitedBody> {
  const declared = Number(req.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, reason: '请求体过大' };
  }
  const reader = req.body?.getReader();
  if (!reader) return { ok: false, status: 400, reason: '无效请求体' };

  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => {});
      return { ok: false, status: 413, reason: '请求体过大' };
    }
    chunks.push(value);
  }
  try {
    const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, reason: '无效请求体' };
  }
}

/**
 * GET /api/backup — 导出全部数据为 JSON 文件（家长身份 + 密码闸）
 *
 * ⚠️ 密码闸（2026-11-28）：与 POST 导入对齐。导出会带出全部儿童 PII + 积分 +
 * 成长事件，会话被劫持时等于「一键拖库」。POST 早就有密码校验（:185-193），
 * 但 GET 一直只检查角色，是个安全盲点。现在两边一致：必须带 ?password= 才能导出。
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') {
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  }

  // 破坏性/敏感操作：校验家长密码（与 POST 导入同口径）。
  const url = new URL(req.url);
  const password = url.searchParams.get('password') ?? '';
  const hashRes = await getPasswordHashById(user.id);
  const hash = String(hashRes[0]?.password_hash ?? '');
  if (!verifyPassword(password, hash)) {
    return NextResponse.json({ error: '家长密码错误' }, { status: 401 });
  }

  const data: Record<string, unknown[]> = { _exported_at: [new Date().toISOString()] };
  for (const t of EXPORT_TABLES) {
    try {
      // users 走列白名单（见 getUsersForBackup），其余表全量导出
      data[t] = t === 'users' ? await getUsersForBackup() : await getAllRowsFromTable(t);
    } catch {
      data[t] = []; // 表可能不存在（旧库），跳过
    }
  }
  const json = JSON.stringify(data, null, 2);
  return new NextResponse(json, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition':
        'attachment; filename="chengcheng-backup-' +
        new Date().toISOString().slice(0, 10) +
        '.json"',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * POST /api/backup/import — 上传备份 JSON 并恢复（家长身份，需要备份文件字段 _exported_at 校验）
 * 危险操作：会覆盖当前数据。前端需二次确认。
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') {
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  }
  const parsed = await readJsonLimited(req, MAX_IMPORT_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.reason }, { status: parsed.status });
  }
  const body = parsed.value as { data?: Record<string, unknown[]>; password?: string };
  const data = body?.data;
  if (!data || typeof data !== 'object' || !Array.isArray(data.users)) {
    return NextResponse.json({ error: '备份文件格式不正确（缺少 users 表）' }, { status: 400 });
  }

  // 预检行数：在进入事务前拦截，避免写到一半才发现超限
  for (const t of IMPORT_TABLES) {
    const rows = data[t];
    if (Array.isArray(rows) && rows.length > MAX_ROWS_PER_TABLE) {
      return NextResponse.json(
        { error: '备份文件中 ' + t + ' 的行数超过上限 ' + MAX_ROWS_PER_TABLE },
        { status: 413 }
      );
    }
  }

  // 破坏性操作：校验家长密码（不再用硬编码 'CONFIRM' 占位）。
  const password = typeof body.password === 'string' ? body.password : '';
  const hashRes = await getPasswordHashById(user.id);
  const hash = String(hashRes[0]?.password_hash ?? '');
  if (!verifyPassword(password, hash)) {
    return NextResponse.json({ error: '家长密码错误' }, { status: 401 });
  }

  // ⚠️ 在 DELETE 之前抓取现有密码哈希：备份文件不含该列（见 GET 侧说明），
  // 而 password_hash 是 NOT NULL 列，恢复时需要按 id 回填，否则账号无法登录。
  // 备份里若出现了库里不存在的 id，则用一个不可登录的占位哈希兜底
  // （bcrypt 的固定串，无法通过任何密码校验，也不该让人猜到默认口令）。
  // 2026-12-15：users 表只接受**本机已存在**的 id。
  // 备份导入曾允许带任意 users 行：一段 JSON 就能新增一个 role=parent 的账号，
  // 等于借备份通道给自己开后门。现在库里没有的 id 一律拒绝（整份备份 422 不动库），
  // 已有账号的 password_hash / username / role / parent_id 也一律以当前库为准，
  // 备份只能恢复展示名等资料，不能改身份、更不能提权。
  // 代价：不能在空库里凭一份备份重建账号（本接口本来也要求家长先登录）。
  const existingHashes = await getAllPasswordHashes();
  const existingUsers = await getUsersForBackup();
  const passwordHashesById = new Map<number, string>();
  for (const row of existingHashes) {
    passwordHashesById.set(Number(row.id), String(row.password_hash));
  }
  const existingById = new Map<number, Record<string, unknown>>();
  for (const row of existingUsers) {
    existingById.set(Number(row.id), row as Record<string, unknown>);
  }
  const unknownUserIds: unknown[] = [];
  for (const raw of data.users) {
    const id = Number((raw as Record<string, unknown> | null)?.id);
    if (!Number.isInteger(id) || !existingById.has(id)) {
      unknownUserIds.push((raw as Record<string, unknown> | null)?.id ?? raw);
    }
  }
  if (unknownUserIds.length > 0) {
    return NextResponse.json(
      {
        error:
          '备份里有本机不存在的账号 id（' +
          unknownUserIds.slice(0, 5).join(', ') +
          '）：只能恢复已有账号的数据，不能通过备份新增账号',
      },
      { status: 422 }
    );
  }

  // 逐表恢复：先清空再插入，整段放进互斥锁保护的写事务，失败整体回滚。
  //
  // ⚠️ 这里**不能**用 `PRAGMA foreign_keys = OFF`。实测它是**连接级**的：
  // libSQL 本地驱动全局只有一个连接，被关闭后其它并发请求（渲染页面、记一笔打卡）
  // 在这段窗口内同样失去外键保护、能写进孤儿行；而 withWriteLock 只串行化**写**，
  // 读请求根本不受它约束。原实现里两处 `.catch(() => {})` 还会在「恢复外键」
  // 本身失败时静默吞掉，进程就带着外键关闭的状态一直跑下去直到重启。
  //
  // 改用 `PRAGMA defer_foreign_keys = ON`：它是**事务级**的，只把外键检查推迟到
  // COMMIT，因此「先清子表、再清父表、再按顺序插回」这种合法的恢复顺序可以走完，
  // 而事务外 foreign_keys 始终保持 1（已实测验证）。
  return withWriteLock(async () => {
    await beginWriteTransaction();
    try {
      // 事务内推迟外键检查；随 COMMIT 自动失效，无需手动恢复。
      await deferForeignKeyChecks();
      // 恢复失败的表（触发整体回滚，见下方说明）
      const failedTables: string[] = [];
      // 先清空所有表（按外键依赖顺序）；sessions 不在 IMPORT_TABLES 里
      for (const t of IMPORT_TABLES) {
        if (!allowed.has(t)) continue;
        if (!Array.isArray(data[t])) continue;
        try {
          await deleteAllFromTable(t);
        } catch {
          /* 表不存在跳过 */
        }
      }
      // 逐表恢复数据
      for (const t of IMPORT_TABLES) {
        if (!allowed.has(t)) continue;
        const rows = data[t];
        if (!Array.isArray(rows) || rows.length === 0) continue;
        try {
          // 列名白名单：只允许目标表真实存在的列，杜绝备份 JSON 里的列名注入。
          const info = await getTableColumns(t);
          const validCols = new Set((info as Array<{ name?: unknown }>).map((r) => String(r.name)));
          if (validCols.size === 0) continue;
          // ⚠️ 不要用 db.batch()：实测它会**隐式提交并结束**外层的手动事务
          // （随后 batch 自身再开一个事务），导致：
          //   ① 手动 COMMIT 报 "cannot commit - no transaction is active"；
          //   ② 更要命的是原子性失效 —— 每张表各自提交，中途失败会留下
          //      「清了一半」的残缺库状态，而代码注释声称"失败整体回滚"。
          // 因此这里逐条 execute()，让所有写入真正落在同一个事务里。
          for (const row of rows) {
            const r = row as Record<string, unknown>;
            // users 表：备份里刻意不含 password_hash（见 GET 侧说明），
            // 而 password_hash 是 NOT NULL 列，必须回填**清表前**记下的原哈希。
            // 身份列（username/role/parent_id）同样以当前库为准，防止备份改角色提权。
            if (t === 'users') {
              const orig = existingById.get(Number(r.id));
              const origHash = passwordHashesById.get(Number(r.id));
              if (!orig || !origHash) continue;
              r.password_hash = origHash;
              r.username = orig.username;
              r.role = orig.role;
              r.parent_id = orig.parent_id;
            }
            const cols = Object.keys(r).filter((c) => validCols.has(c));
            if (cols.length === 0) continue;
            const values = cols.map((c) =>
              r[c] === undefined || r[c] === null ? null : (r[c] as string | number | boolean)
            );
            await createRowInTable(t, cols, values);
          }
        } catch (err) {
          // 单表恢复失败：不再静默吞掉。该表已被 DELETE 且前 k 行已插入，
          // 继续提交会留下「清空且部分恢复」的残缺状态还谎报成功（第五轮
          // 审查 2026-11-12）。记录失败表，走整体 ROLLBACK 回到导入前，
          // 并在响应里明确告知失败明细。
          failedTables.push(t + '：' + (err instanceof Error ? err.message : String(err)));
          break;
        }
      }
      if (failedTables.length > 0) {
        await rollbackWriteTransaction();
        return NextResponse.json(
          {
            ok: false,
            error: '恢复失败，已回滚到导入前的状态。失败明细：' + failedTables.join('；'),
          },
          { status: 422 }
        );
      }
      // COMMIT 时才真正做外键检查（defer_foreign_keys 的语义）：
      // 若恢复数据留下了孤儿行，这里会失败 → 走 ROLLBACK，不会写进残缺库。
      await commitWriteTransaction();
      return NextResponse.json({
        ok: true,
        message: '数据已恢复（' + IMPORT_TABLES.length + ' 张表，登录会话需重新登录）✅',
      });
    } catch (e) {
      // 无需再手动恢复 foreign_keys：defer_foreign_keys 随 ROLLBACK 自动失效，
      // 事务外的外键保护自始至终都是开着的。
      await rollbackWriteTransaction().catch(() => {});
      // 细节只写日志：原先把原始异常回传客户端，会泄露表名/驱动信息
      serverLog.error('api.backup.import_failed', { route: '/api/backup', method: 'POST', err: e });
      return NextResponse.json({ error: '恢复失败，请稍后重试或查看容器日志' }, { status: 500 });
    }
  });
}
