import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { getChildId } from '@/lib/db';
import { dateStr, addDays } from '@/lib/date';
import {
  getDueMistakeCount,
  getDueMistakes,
  getUnresolvedMistakeCount,
  findOpenMistake,
  refreshMistake,
  insertMistake,
  runPracticeTransaction,
} from '@/lib/repo/practice';

// 本地日统一走 lib/date.ts（此前这里手写 localDate 副本，正是历史时区 bug 的温床）。

// 取当前孩子待复习 + 未解决总数。
// ?count=1（2026-11-10 第三轮审查）：徽标等轻量消费方只需要「今天要复习几个」，
// 完整响应会把全部 due 行（含 answer/wrong 等列）拉给客户端，孩子每天首屏
// 白传几 KB～几十 KB JSON。count 模式只回 COUNT，两个数字一条 SQL。
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const childId = user.role === 'child' ? user.id : await getChildId(user);
  if (!childId) return NextResponse.json({ error: '没有孩子账号' }, { status: 404 });
  const today = dateStr();
  if (req.nextUrl.searchParams.get('count')) {
    return NextResponse.json({ dueCount: await getDueMistakeCount(childId, today) });
  }
  const [due, total] = await Promise.all([
    getDueMistakes(childId, today),
    getUnresolvedMistakeCount(childId),
  ]);
  return NextResponse.json({ due, total });
}

// 记录一次错题 / 错词（孩子端）
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '只有孩子可以记录' }, { status: 403 });
  const body = await safeJson(req, {});
  const { subject, kind, prompt, answer, wrong, source_module, chapter, error_type } = body as {
    subject?: string;
    kind?: string;
    prompt?: string;
    answer?: string;
    wrong?: string;
    source_module?: string;
    chapter?: string;
    error_type?: string;
  };
  if (!subject || !prompt || answer === undefined) {
    return NextResponse.json({ error: '参数缺失' }, { status: 400 });
  }
  const nextReview = addDays(dateStr(), 1);
  // 同一道题若已存在未解决记录，则刷新为「明天再复习」并重置间隔。
  //
  // ⚠️ 「先 SELECT 再 INSERT/UPDATE」在并发下会重复插入：孩子连点两次提交同一道错题
  // （或前端重试、多标签页），两个请求都查到「没有未解决记录」，于是各插一条 ——
  // 复习列表里同一道题出现两次。本仓其他地方已经改用原子写法
  // （progress-store.ts:82 的 UPSERT、castle.ts:73 的 ON CONFLICT DO NOTHING），
  // 这里用 runPracticeTransaction（写锁 + 显式事务）把「查 + 写」收成一段临界区。
  //
  // 注：resolved 参与查询条件，无法直接建 UNIQUE(child_id,subject,prompt,answer)
  // 约束（会挡住「复习完又错、应当新开一条」的场景），所以用事务串行化。
  return runPracticeTransaction(async () => {
    const existId = await findOpenMistake(user.id, subject, prompt, String(answer));
    if (existId !== null) {
      await refreshMistake({
        id: existId,
        wrong: wrong ?? null,
        nextReview,
        sourceModule: source_module ?? null,
        chapter: chapter ?? null,
        errorType: error_type ?? null,
      });
    } else {
      await insertMistake({
        childId: user.id,
        subject,
        kind: kind || '',
        prompt,
        answer: String(answer),
        wrong: wrong ?? null,
        sourceModule: source_module ?? null,
        chapter: chapter ?? null,
        errorType: error_type ?? null,
        nextReview,
      });
    }
    return { commit: true, value: NextResponse.json({ ok: true }) };
  });
}
