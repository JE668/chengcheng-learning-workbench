import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getChildId, getChildProfile } from '@/lib/db';
import { getWeekAggregates, getMistakeSubjectKindStats } from '@/lib/repo/reports';
import { getBadges, getMokoProgress } from '@/lib/castle';
import { dateStr, mondayOf } from '@/lib/date';
import PrintButton from '@/components/PrintButton';
import Certificate from '@/components/Certificate';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { FeltCard } from '@/components/design-system';
import { getWeakestKnowledgePoint } from '@/lib/mastery-store';
import { parsePref } from '@/lib/cert';
import { buildParentReportInsights } from '@/lib/parent-report-insights';

// 解析 users.cert_pref（JSON 字符串），非法/为空时返回 null
export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') redirect('/home');
  const childId0 = await getChildId(user);
  // 只取需要的三列：原先 SELECT * 会把 password_hash 一并读进 RSC 内存
  const profile = await getChildProfile(childId0 ?? -1);
  const childId = profile ? profile.id : 0;
  const childName = profile ? profile.name : '小朋友';
  const initialPref = parsePref(profile?.certPref ?? null);

  const now = new Date();
  const weekStart = mondayOf(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  const ws = dateStr(weekStart);
  const we = dateStr(weekEnd);

  // 四个聚合查询相互无依赖——并行（此前串行 4 个往返，报表页
  // 首屏在 NAS 本地库上也要多吃 3 拍）。有孩子才查；旧表缺失按空集。
  const [week, weakestMastery] = profile
    ? await Promise.all([
        getWeekAggregates(childId, ws, we),
        getWeakestKnowledgePoint(childId).catch(() => null),
      ])
    : [
        {
          daily: { rows: [] },
          checkins: { rows: [] },
          practices: { rows: [] },
          studyTime: { rows: [] },
          resolvedCount: 0,
        },
        null,
      ];

  const daily = week.daily;
  const checkinRows = week.checkins;
  const practiceRows = week.practices;
  const studyTime = week.studyTime;
  const resolvedCount = week.resolvedCount;

  const pointsWeek = daily.rows.reduce((s: number, r) => s + Number(r.total ?? 0), 0);
  const fullDays = checkinRows.rows.filter((r) => Number(r.n) === 3).length;
  const activeDays = checkinRows.rows.length;
  const practiceDays = practiceRows.rows.filter((r) => Number(r.completed) === 1).length;
  const minutesWeek = studyTime.rows.reduce((s: number, r) => s + Number(r.minutes ?? 0), 0);

  // moko 进度 / 薄弱点聚合 / 徽章彼此无依赖——与上面同理并行（此前又串行 3 拍）。
  const [mokoProgress, weakRows, badges] = profile
    ? await Promise.all([
        getMokoProgress(childId),
        getMistakeSubjectKindStats(childId),
        getBadges(childId),
      ])
    : [
        { owned: 0, total: 0, percent: 0 },
        [] as Awaited<ReturnType<typeof getMistakeSubjectKindStats>>,
        [] as Awaited<ReturnType<typeof getBadges>>,
      ];
  const mokoCount = mokoProgress.owned;
  const KIND_LABEL: Record<string, string> = {
    pinyin: '拼音',
    math: '数学',
    english: '英语',
    char: '识字',
    poem: '古诗',
    other: '其他',
  };
  const SUBJECT_HINT: Record<string, string> = {
    语文: '多做「拼音拼读乐园」「象形字」「古诗填空」',
    数学: '多做「每日一练」数学题和「分与合」',
    英语: '多听 RAZ 绘本和英语单词点读',
  };
  const weakness = weakRows
    .map((r) => ({
      subject: String(r.subject),
      kind: String(r.kind),
      n: Number(r.n),
      unsolved: Number(r.unsolved ?? 0),
    }))
    .filter((w) => w.unsolved > 0);

  const earnedBadges = badges.filter((b) => b.earned);

  const insights = buildParentReportInsights({
    fullDays,
    activeDays,
    practiceDays,
    pointsWeek,
    minutesWeek,
    resolvedMistakes: resolvedCount,
    unsolvedMistakes: weakness.reduce((sum, item) => sum + item.unsolved, 0),
    weakestMastery,
  });

  const weekLabel = `${ws} ~ ${we}`;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="no-print">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <h1 className="page-title">学习报告 📈</h1>
          <ChildSwitcher />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {[
            { label: '本周积分', value: pointsWeek, color: 'border-[#f3c9b8] bg-[#fde2da]' },
            { label: '全勤天数', value: `${fullDays} 天`, color: 'border-[#cfe3f2] bg-[#dcecf7]' },
            {
              label: '活跃天数',
              value: `${activeDays} 天`,
              color: 'border-[#f6d48a] bg-[#fff1c9]',
            },
            {
              label: '本周学习时长',
              value:
                minutesWeek >= 60
                  ? `${Math.floor(minutesWeek / 60)} 时 ${minutesWeek % 60} 分`
                  : `${minutesWeek} 分`,
              color: 'border-[#c9e3d4] bg-[#d9f0e2]',
            },
            { label: '累计攻克错题', value: resolvedCount, color: 'border-[#e3d6ec] bg-[#ece1f6]' },
          ].map((s) => (
            <div
              key={s.label}
              className={`rounded-3xl border-2 p-4 text-center shadow-[0_4px_0_#ecd6c1] ${s.color} text-[#5b4032]`}
            >
              <div className="text-3xl font-black">{s.value}</div>
              <div className="text-xs opacity-90 mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        <FeltCard theme="pink" className="mb-6 p-4 bg-white">
          <h2 className="text-xl font-bold text-[#b0523a] mb-3">📌 本周结论与陪练建议</h2>
          <div className="space-y-3 text-sm">
            <div className="rounded-2xl bg-[#e9f5ee] p-3">
              <p className="font-bold text-[#2f7b62] mb-1">做得好</p>
              <p className="text-[#5b4032]">{insights.doingWell}</p>
            </div>
            <div className="rounded-2xl bg-[#fdeee9] p-3">
              <p className="font-bold text-[#b0523a] mb-1">需要关注</p>
              <p className="text-[#5b4032]">{insights.needsAttention}</p>
            </div>
            <div className="rounded-2xl bg-[#eaf4fb] p-3">
              <p className="font-bold text-[#2f6b8a] mb-1">今天可以陪练什么</p>
              <p className="text-[#5b4032]">{insights.practiceToday}</p>
              {insights.actions.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {insights.actions.map((action) => (
                    <a
                      key={action.href + action.label}
                      href={action.href}
                      className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-4 py-1.5 text-sm font-bold text-[#4a2c1c] shadow-[0_3px_0_#c97c48] transition-transform hover:scale-105 active:scale-95"
                    >
                      {action.label} →
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </FeltCard>

        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-3">近 7 天每日积分（{weekLabel}）</h2>
          <div className="space-y-3">
            {daily.rows.map((r) => (
              <div key={String(r.day)} className="flex items-center gap-3">
                <span className="w-24 text-[#6b5040] text-sm">{String(r.day)}</span>
                <div className="flex-1 h-6 bg-[#f6e7d6] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#f6c56b] to-[#f28f6b]"
                    style={{ width: `${Math.min(100, Number(r.total))}%` }}
                  ></div>
                </div>
                <span className="w-12 text-right font-bold text-[#b0523a]">{Number(r.total)}</span>
              </div>
            ))}
            {daily.rows.length === 0 && <div className="text-[#6b5040]">本周还没有积分记录</div>}
          </div>
        </FeltCard>

        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-3">近 7 天学习时长（分钟）</h2>
          <div className="space-y-3">
            {studyTime.rows.length > 0 ? (
              studyTime.rows.map((r) => {
                const m = Number(r.minutes ?? 0);
                return (
                  <div key={String(r.day)} className="flex items-center gap-3">
                    <span className="w-24 text-[#6b5040] text-sm">{String(r.day)}</span>
                    <div className="flex-1 h-6 bg-[#f6e7d6] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#9ed1bb] to-[#7fbf9e]"
                        style={{ width: `${Math.min(100, (m / 120) * 100)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-bold text-[#2f6b55]">{m} 分</span>
                  </div>
                );
              })
            ) : (
              <div className="text-[#6b5040]">
                还没有时长记录——孩子打开学习页保持前台，每分钟自动累计～
              </div>
            )}
          </div>
        </FeltCard>

        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-3">🔍 薄弱点分析</h2>
          {weakness.length === 0 ? (
            <p className="text-[#6b5040]">暂时没有未掌握的错题，孩子的掌握情况很棒！继续保持～</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 mb-3">
                {weakness.map((w) => (
                  <span
                    key={`${w.subject}-${w.kind}`}
                    className="px-3 py-1.5 rounded-full bg-[#fdeee9] text-sm font-bold text-[#b0523a]"
                  >
                    {w.subject}·{KIND_LABEL[w.kind] ?? w.kind}{' '}
                    <span className="opacity-80">({w.unsolved} 道待练)</span>
                  </span>
                ))}
              </div>
              <ul className="text-[#6b5040] text-sm space-y-1 list-disc list-inside">
                {weakness.slice(0, 4).map((w) => (
                  <li key={`${w.subject}-${w.kind}-tip`}>
                    {w.subject}的{KIND_LABEL[w.kind] ?? w.kind}出现 {w.unsolved} 道还没掌握，建议：
                    {SUBJECT_HINT[w.subject] ?? '针对性多练一练'}。
                  </li>
                ))}
              </ul>
              <p className="text-xs text-[#6b5040] mt-2">
                提示：错题本里的题目会按遗忘曲线自动回炉，点「错题复习」就能练。
              </p>
            </>
          )}
        </FeltCard>

        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-3">🐰 萌可收集进度</h2>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[#6b5040] text-sm">
              已收集 {mokoProgress.owned} / {mokoProgress.total} 只萌可
            </span>
            <span className="font-black text-[#2f6b55]">
              {Math.round(mokoProgress.percent * 100)}%
            </span>
          </div>
          <div className="h-5 bg-[#f6e7d6] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f6c56b] to-[#9ed1bb] transition-all"
              style={{ width: `${Math.min(100, Math.round(mokoProgress.percent * 100))}%` }}
            ></div>
          </div>
          <p className="text-xs text-[#6b5040] mt-2">
            图鉴共 {mokoProgress.total}{' '}
            种萌可，按「唯一角色」去重统计（爱心/正正/唱唱等既来自打卡也来自剧情，只算 1 只）。
          </p>
        </FeltCard>

        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-2">
            🏅 已点亮徽章（{earnedBadges.length}/{badges.length}）
          </h2>
          <div className="flex flex-wrap gap-2">
            {earnedBadges.map((b) => (
              <span
                key={b.id}
                className="px-3 py-1.5 rounded-full bg-[#ffe3c8] text-sm font-bold text-[#7a4a00]"
              >
                {b.emoji} {b.name}
              </span>
            ))}
            {earnedBadges.length === 0 && (
              <span className="text-[#6b5040]">还没有徽章，继续加油～</span>
            )}
          </div>
        </FeltCard>

        <div className="text-center mb-8">
          <PrintButton />
        </div>
      </div>

      {/* 🏆 可打印奖状（真实萌可图案 + 孩子自选定制，选择存于云端 users.cert_pref） */}
      <Certificate
        data={{
          childName,
          weekLabel,
          pointsWeek,
          fullDays,
          activeDays,
          resolvedCount,
          mokoCount,
          earnedBadges: earnedBadges.map((b) => ({ emoji: b.emoji, name: b.name })),
          date: dateStr(now),
        }}
        editable={false}
        initialPref={initialPref}
      />
    </div>
  );
}
