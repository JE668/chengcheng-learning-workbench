import { getCurrentUser, resolveChildId } from '@/lib/auth';
import { getChildPoints } from '@/lib/db';
import {
  getRecentCompletions,
  getRecentRedemptions,
  getPointsByDay,
  getCheckinSubjectsByDay,
  getUnresolvedTroubleDays,
} from '@/lib/repo/record';
import { getGrowthDiary } from '@/lib/castle';
import { getModuleProgressAll } from '@/lib/progress-store';
import Link from 'next/link';
import GrowthTree from '@/components/GrowthTree';
import CheckinCalendar from '@/components/CheckinCalendar';
import { EmptyState } from '@/components/EmptyState';
import { dateStr } from '@/lib/date';
import { FeltCard } from '@/components/design-system';

export default async function RecordPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child') return null;

  // 以下 7 组查询彼此无依赖（都只依赖 user.id / childId），一次性并行发起。
  // 原先是逐个 await：RSC 首屏要把这些往返**串行叠满**，而成长记录是孩子常刷页面。
  // 依赖关系已逐一核对：
  //   · resolveChildId 只读 users，不依赖任何一条查询
  //   · getGrowthDiary / getModuleProgressAll / 三条统计 SQL 都只按 child_id 取数
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const calStartDate = new Date();
  calStartDate.setDate(calStartDate.getDate() - 34);

  // ⚠️ 日期一律用 dateStr()（本地日），不能用 toISOString().split('T')[0]（UTC 日）：
  // 下面的 SQL 用的是 DATE(created_at, 'localtime')，拿 UTC 日去比会在东八区
  // 每天 16:00 之后错开一天（周趋势/日历会整体偏移）。src/lib/date.ts 是全仓
  // 唯一的「本地日」出口。
  const weekStart = dateStr(weekAgo);
  const calStart = dateStr(calStartDate);

  const [points, comps, redeems, diary, childId, ptsByDay, calByDay, calTroubleSet] =
    await Promise.all([
      getChildPoints(user.id),
      getRecentCompletions(user.id, 30),
      getRecentRedemptions(user.id, 10),
      getGrowthDiary(user.id, 20),
      resolveChildId(user),
      getPointsByDay(user.id, weekStart),
      getCheckinSubjectsByDay(user.id, calStart),
      getUnresolvedTroubleDays(user.id, calStart),
    ]);

  // RSC 直查库：获取当前孩子的所有模块进度，传给 GrowthTree 避免客户端请求 API
  const moduleProgress = childId ? await getModuleProgressAll(childId) : [];

  const weeklyTrend: { day: string; pts: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    weeklyTrend.push({ day: dateStr(d), pts: ptsByDay.get(dateStr(d)) ?? 0 });
  }
  const calDays: { day: string; count: number; hasTrouble: boolean }[] = [];
  for (let i = 34; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dateStr(d);
    const subs = calByDay.get(key) ?? new Set<string>();
    calDays.push({ day: key, count: subs.size, hasTrouble: calTroubleSet.has(key) });
  }

  return (
    <div className="mx-auto max-w-3xl fade-up">
      <h1 className="page-title mb-4">学习记录 🏆</h1>
      <Link
        href="/cert"
        className="felt-card felt-peach felt-stitched mb-6 block rounded-[1.5rem] p-4 text-[#5b4032] transition hover:scale-[1.01]"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">🎖️ 我的奖状</div>
            <div className="text-sm text-[#6b5040]">选喜欢的萌可和颜色，做专属奖状～</div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <div className="mb-6 grid grid-cols-2 gap-4">
        <FeltCard tone="lilac" className="text-center">
          <div className="text-4xl font-black tabular-nums text-[#b0523a]">{points}</div>
          <div className="mt-1 text-sm font-bold text-[#6b5040]">当前积分</div>
        </FeltCard>
        <FeltCard tone="sky" className="text-center">
          <div className="text-4xl font-black tabular-nums text-[#2f5f82]">{comps.length}</div>
          <div className="mt-1 text-sm font-bold text-[#6b5040]">完成次数</div>
        </FeltCard>
      </div>

      {/* 近 7 天积分趋势 */}
      {weeklyTrend.length > 0 && (
        <FeltCard tone="cream" className="mb-6">
          <h2 className="mb-3 text-xl font-bold text-[#5b4032]">📈 近 7 天积分趋势</h2>
          <div className="relative h-28">
            <svg
              viewBox="0 0 700 140"
              className="h-full w-full overflow-visible"
              preserveAspectRatio="none"
            >
              {[0, 1, 2, 3].map((i) => (
                <line
                  key={i}
                  x1="0"
                  y1={30 + i * 25}
                  x2="700"
                  y2={30 + i * 25}
                  stroke="#ead6c0"
                  strokeWidth="1"
                />
              ))}
              <path
                d={
                  'M' +
                  weeklyTrend
                    .map((p, i) => {
                      const x = 50 + (i * 600) / 6;
                      const maxPts = Math.max(...weeklyTrend.map((w) => w.pts), 1);
                      return x + ',' + (130 - (p.pts / maxPts) * 90);
                    })
                    .join(' L') +
                  ' L' +
                  (50 + 600) +
                  ',130 L50,130 Z'
                }
                fill="url(#gradient)"
                opacity="0.3"
              />
              <path
                d={
                  'M' +
                  weeklyTrend
                    .map((p, i) => {
                      const x = 50 + (i * 600) / 6;
                      const maxPts = Math.max(...weeklyTrend.map((w) => w.pts), 1);
                      return x + ',' + (130 - (p.pts / maxPts) * 90);
                    })
                    .join(' L')
                }
                fill="none"
                stroke="#e98a8a"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {weeklyTrend.map((p, i) => {
                const x = 50 + (i * 600) / 6;
                const maxPts = Math.max(...weeklyTrend.map((w) => w.pts), 1);
                const y = 130 - (p.pts / maxPts) * 90;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="5" fill="#e98a8a" stroke="white" strokeWidth="2" />
                    <text x={x} y={145} textAnchor="middle" fill="#7b5a44" fontSize="10">
                      {p.day.slice(5)}
                    </text>
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      fill="#b0523a"
                      fontSize="10"
                      fontWeight="bold"
                    >
                      {p.pts}
                    </text>
                  </g>
                );
              })}
              <defs>
                <linearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f2a66a" />
                  <stop offset="100%" stopColor="#f7c4bd" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </FeltCard>
      )}
      {/* 📅 打卡日历（近 35 天） */}
      <FeltCard tone="cream" className="mb-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-2xl font-black text-[#5b4032]">📅 打卡日历</h2>
          <span className="text-xs text-[#6b5040] sm:text-sm">
            坚持每天三科打卡，日历越来越绿！
          </span>
        </div>
        <CheckinCalendar days={calDays} />
      </FeltCard>

      {/* 🌳 成长树 */}
      <h2 className="mb-3 text-2xl font-black text-[#5b4032]">🌳 我的成长树</h2>
      <GrowthTree progressData={moduleProgress} />

      {/* 📔 萌可成长日记 */}
      <h2 className="mb-3 text-2xl font-black text-[#5b4032]">📔 萌可成长日记</h2>
      <FeltCard tone="sand" className="mb-8">
        {diary.length === 0 ? (
          <EmptyState
            emoji="📔"
            title="还没有日记"
            desc="快去完成打卡，和萌可们一起写成长故事吧！"
          />
        ) : (
          <ol className="relative ml-3 space-y-4 border-l-4 border-[#f0b6a4]/60">
            {diary.map((e) => (
              <li key={e.id} className="ml-5">
                <span className="absolute -left-[14px] flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#f0b6a4] bg-white text-lg shadow">
                  {e.emoji}
                </span>
                <div className="font-bold text-[#5b4032]">{e.title}</div>
                {e.desc && <div className="text-sm text-[#6b5040]">{e.desc}</div>}
                <div className="mt-0.5 text-xs text-[#6b5040]">
                  {e.created_at?.slice(0, 16)?.replace('T', ' ')}
                </div>
              </li>
            ))}
          </ol>
        )}
      </FeltCard>

      <h2 className="mb-3 text-2xl font-black text-[#5b4032]">积分明细</h2>
      <div className="mb-8 space-y-2">
        {comps.map((c, i) => {
          let label = '学习奖励';
          if (c.taskTitle) {
            label = `任务：${c.taskTitle}`;
          } else if (c.source) {
            const src = String(c.source);
            if (src.startsWith('checkin:'))
              label = `每日一练 · ${src.replace('checkin:', '')} 打卡`;
            else if (src.startsWith('story:')) label = '捕捉萌可';
            else if (
              src.startsWith('game-') ||
              src.startsWith('lesson-') ||
              src.startsWith('task-')
            )
              label = `游戏/课程：${src.replace(/^(game|lesson|task)-/, '').replace(/-/g, ' ')}`;
            else label = src.replace(/-/g, ' ');
          }
          return (
            <FeltCard key={i} tone="cream" className="flex justify-between gap-3">
              <span className="font-medium text-[#5b4032]">{label}</span>
              <span className="font-bold text-[#2f7a62]">+{c.points}</span>
            </FeltCard>
          );
        })}
        {comps.length === 0 && (
          <FeltCard tone="cream" className="text-[#6b5040]">
            还没有记录，快去学习吧！
          </FeltCard>
        )}
      </div>

      <h2 className="mb-3 text-2xl font-black text-[#5b4032]">兑换记录</h2>
      <div className="space-y-2">
        {redeems.map((r) => (
          <FeltCard key={r.id} tone="cream" className="flex justify-between gap-3">
            <span className="text-[#5b4032]">{r.rewardName}</span>
            <span
              className={`font-bold ${r.status === 'approved' ? 'text-[#2f7a62]' : r.status === 'rejected' ? 'text-[#b0523a]' : 'text-[#8a5a12]'}`}
            >
              -{r.cost}{' '}
              {r.status === 'pending'
                ? '审核中'
                : String(r.status) === 'approved'
                  ? '已兑换'
                  : '已拒绝'}
            </span>
          </FeltCard>
        ))}
        {redeems.length === 0 && (
          <FeltCard tone="cream" className="text-[#6b5040]">
            还没有兑换记录
          </FeltCard>
        )}
      </div>
    </div>
  );
}
