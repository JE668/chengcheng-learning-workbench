import { NextResponse } from 'next/server';
import { dateStr } from '@/lib/date';
import { isCronAuthorized } from '@/lib/cron-auth';
import { notifyChildSubscribers } from '@/lib/push-notifications';
import {
  countNewMokos,
  countPerfectCheckinDays,
  countResolvedMistakesSince,
  countWeeklyReportSent,
  createWeeklyReportSent,
  createWeeklyReportSentTable,
  getAppErrorStats,
  getChildAccounts,
  getStudyMinutesSum,
} from '@/lib/repo/infra';

export const dynamic = 'force-dynamic';

/**
 * 📊 家长周报（2026-10-19 ⑥号升级）
 *
 * 每周日晚推送每个孩子的「本周学习周报」：
 *   - 三科打卡天数（全勤 7 天 = 满分）、学习分钟数、错题清零数
 *   - 本周新解锁的萌可数量（moko_owned 本周新增）
 *   - 下周建议（基于数据的三条固定策略之一）
 *
 * 部署：NAS crontab 周日 20:00（与每日 remind 的 19:00 错开）：
 *   curl -X POST -H "Authorization: $CRON_SECRET" http://127.0.0.1:<port>/api/cron/weekly-report
 *
 * 幂等：同一自然日重复调用只推一次（weekly_report_sent 表按 day 记录）。
 * 推送通道复用 notifyChildSubscribers（家长在孩子视角开过推送即可收到）。
 */
export async function POST(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 401 });
  }
  const today = dateStr();

  // 周报只在周日发（crontab 排周日，但手动调用也尊重语义）
  const dayOfWeek = new Date(today + 'T12:00:00').getDay();
  if (dayOfWeek !== 0) {
    return NextResponse.json({ ok: true, skipped: '今天不是周日，不发周报' });
  }

  // 幂等闸：今天已发过就跳过
  try {
    const sent = await countWeeklyReportSent(today);
    if (Number(sent[0]?.n ?? 0) > 0) {
      return NextResponse.json({ ok: true, skipped: '今日周报已发过（幂等）' });
    }
  } catch {
    /* 表不存在（旧库未迁移）→ 建表后继续；本次仍会正常推送 */
    await createWeeklyReportSentTable();
  }

  const weekAgo = new Date(new Date(today + 'T12:00:00').getTime() - 6 * 86400000)
    .toISOString()
    .slice(0, 10);

  const children = await getChildAccounts();

  // ⑤ 应用健康：本地错误聚合（Sentry 之外的家长可见回路）
  let healthNote = '';
  try {
    const errs = await getAppErrorStats(weekAgo, today);
    const errKinds = Number(errs[0]?.n ?? 0);
    const errTotal = Number(errs[0]?.total ?? 0);
    if (errTotal > 0) {
      healthNote = `（应用健康：本周出现 ${errTotal} 次异常、${errKinds} 类问题，已自动记录，持续出现请联系开发者）`;
    }
  } catch {
    /* 旧库未迁移到 v27 时跳过健康行，不影响周报主流程 */
  }

  let pushed = 0;
  const details: string[] = [];

  for (const c of children) {
    const childId = Number(c.id);
    const name = String(c.display_name ?? '孩子');

    // ① 三科全勤天数（每天 3 科都 confirmed 才算一天全勤）
    const fullDays = await countPerfectCheckinDays(childId, weekAgo, today);
    const perfectDays = Number(fullDays[0]?.n ?? 0);

    // ② 学习分钟数（study_sessions 心跳分钟合计）
    // study_sessions 在全新库未迁移时可能不存在：缺失按 0 分钟处理，不阻断周报
    const mins = await getStudyMinutesSum(childId, weekAgo, today).catch(() => []);
    const minutes = Number(mins[0]?.m ?? 0);

    // ③ 本周新解锁萌可
    const newMokos = await countNewMokos(childId);
    const mokos = Number(newMokos[0]?.n ?? 0);

    // ④ 错题清零
    // mistakes 表无 updated_at：resolved=1 后 next_review 停在最后复习日，
    // 用它近似「本周清掉的错题」（freshness 足够周报粒度）
    const resolved = await countResolvedMistakesSince(childId, weekAgo);
    const fixedMistakes = Number(resolved[0]?.n ?? 0);

    // 下周建议（按最短板给一条，不做硬评判）
    let tip: string;
    if (perfectDays < 4) tip = '下周试试每天固定「学习时间」，打卡习惯最养人～';
    else if (fixedMistakes === 0) tip = '错题本里的小卫士等着复习，每天清 3 道就够～';
    else if (minutes < 60) tip = '本周学习时长偏少，下周每天 10 分钟就很棒～';
    else tip = '节奏很好！下周保持住，可以挑战更难的模块～';

    const body =
      `📊 ${name} 的本周周报：全勤 ${perfectDays}/7 天，学习 ${minutes} 分钟，` +
      `新萌可 +${mokos}，错题清零 ${fixedMistakes} 道。${tip}${healthNote}`;

    const { success } = await notifyChildSubscribers(childId, {
      title: `📊 ${name} 的一周学习报告`,
      body,
      icon: '/icons/icon-192.png',
    });
    pushed += success;
    details.push(
      `${name}: 全勤${perfectDays}/7 · ${minutes}min · +${mokos}萌可 · 推送${success ? '✓' : '✗'}`
    );
  }

  // 幂等标记（无论有没有订阅者成功——"发过"以调用为准，无订阅者重试无意义）
  await createWeeklyReportSent(today);

  return NextResponse.json({
    ok: true,
    pushed,
    children: children.length,
    details,
  });
}
