import { getCurrentUser } from '@/lib/auth';
import { getChildId, getChildPoints, getChildProfile, getChildrenOfParent } from '@/lib/db';
import {
  getOwnedMokoCount,
  getTaskCompletionStats,
  getPublishedTaskCount,
  getPendingRedemptionCount,
  getCompletedCount,
  getTodayCheckinSubjects,
  getPendingTimeGlassRequests,
} from '@/lib/repo/dashboard';
import { getPointsByDay } from '@/lib/repo/record';
import { getGameRunFacts, getGameStats } from '@/lib/repo/game-runs';
import { getClaimedLayerRewards } from '@/lib/repo/layer-rewards';
import { getCastleState } from '@/lib/castle';
import { buildGameReport, GAME_REPORT_WINDOW_DAYS, type GameReport } from '@/lib/game-report';
import { buildAdventureReport, type AdventureReport } from '@/lib/adventure-report';
import AdventureReportCard from '@/components/parent/AdventureReportCard';
import { getTodayPractice } from '@/lib/daily-practice';
import { addDays, dateStr } from '@/lib/date';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import TimeGlassApproveList from '@/components/parent/TimeGlassApproveList';
import GameReportCard from '@/components/parent/GameReportCard';
import { FeltCard, type ClayCardTheme } from '@/components/design-system';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') return null;
  const childId = await getChildId(user);
  // 多娃对比数据：取该家长名下所有孩子（按 parent_id 隔离，避免读到他人家孩子）
  let allChildren: {
    name: string;
    points: number;
    streak: number;
    mokoCount: number;
    tasksDone: number;
    tasksTotal: number;
  }[] = [];
  try {
    const childrenList = await getChildrenOfParent(user.id);
    if (childrenList.length > 1) {
      const results = await Promise.all(
        childrenList.map(async (ch) => {
          const cid = ch.id;
          const pts = await getChildPoints(cid);
          let streak = 0;
          try {
            const p = await getTodayPractice(cid, false);
            streak = p.practiceStreak ?? 0;
          } catch {}
          let mokos = 0;
          try {
            mokos = await getOwnedMokoCount(cid);
          } catch {}
          // 任务反馈（多娃看板增强，2026-10-17）：该孩子可见的任务
          //（全家 NULL + 指派给自己的，与孩子端 GET /api/tasks 同口径）
          // 里完成了几个。completions 无日期列（任务终身一次），
          // 展示语义是「这些任务做完了几个」，非「今天做的」。
          let tasksDone = 0;
          let tasksTotal = 0;
          try {
            const stats = await getTaskCompletionStats(cid);
            tasksTotal = stats.total;
            tasksDone = stats.done;
          } catch {}
          return {
            name: ch.displayName,
            points: pts,
            streak,
            mokoCount: mokos,
            tasksDone,
            tasksTotal,
          };
        })
      );
      allChildren = results;
    }
  } catch {
    /* 忽略 */
  }

  // 这三个统计与 childId 无关，先行发起，与后面的多娃数据并行。
  const tasksP = getPublishedTaskCount();
  const pendingP = getPendingRedemptionCount();

  // 只取需要的列：原先 SELECT * 会把 password_hash 一并读进 RSC 内存
  const childProfile = await getChildProfile(childId ?? -1);
  const cId = childProfile ? childProfile.id : null;
  // 以下四组只依赖 cId，彼此无先后关系，并行取回。
  // 原先逐个 await 会把 4~5 次串行往返叠在首屏上（家长看板是常刷页面）。
  const [pointsP, compsP, practiceP, checkinsP] = await Promise.all([
    cId ? getChildPoints(cId) : Promise.resolve(0),
    cId ? getCompletedCount(cId) : Promise.resolve(0),
    cId ? getTodayPractice(cId, false).catch(() => null) : Promise.resolve(null),
    cId
      ? getTodayCheckinSubjects(cId).catch(() => [] as string[])
      : Promise.resolve([] as string[]),
  ]);
  const points = pointsP;
  const comps = compsP;
  const [tasks, pending] = await Promise.all([tasksP, pendingP]);

  // 今日完成情况（数据已在上面的 Promise.all 里取回）
  let todayDone = false;
  const todaySubj = { 语文: false, 数学: false, 英语: false };
  if (cId && practiceP) {
    todayDone = practiceP.completed;
    for (const subject of checkinsP) todaySubj[subject as keyof typeof todaySubj] = true;
  }

  // 萌可收集进度（仅用于后续显示，已通过 getMokoProgress 获取）

  // 待审批时光沙漏申请
  let timeglassRequests: { id: number; text: string; createdAt: string }[] = [];
  try {
    if (cId) {
      timeglassRequests = await getPendingTimeGlassRequests(cId);
    }
  } catch {
    /* 忽略 */
  }

  // 本周积分趋势（最近 7 天每日积分）
  const weeklyPoints: { day: string; points: number }[] = [];
  try {
    if (cId) {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      // 用本地日（dateStr），与 SQL 的 DATE(created_at,'localtime') 保持一致，
      // 避免 UTC 日界在本地时区（东八区等）午夜前后错一天。
      const weekStart = dateStr(weekAgo);
      const dayMap = await getPointsByDay(cId, weekStart);
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = dateStr(d);
        weeklyPoints.push({ day: key, points: dayMap.get(key) ?? 0 });
      }
    }
  } catch {
    /* 忽略 */
  }

  // 游戏乐园战绩（服务端台账 game_runs，已结算对局）：聚合规则全在 game-report 纯函数里，
  // 这里只负责取数与「今天/本周起点」。取数失败只是这张卡不显示，不影响看板其它部分。
  let gameReport: GameReport | null = null;
  try {
    if (cId) {
      const facts = await getGameRunFacts(cId, GAME_REPORT_WINDOW_DAYS);
      const todayStr = dateStr();
      gameReport = buildGameReport(facts, {
        today: todayStr,
        weekStart: addDays(todayStr, -6),
      });
    }
  } catch {
    /* 忽略 */
  }

  // 冒险地图进度：与孩子端同一套纯函数（adventure-map / adventure-rewards），
  // 这里只补三份输入：逐关成绩（game_runs）、城堡繁荣度、已领层奖励（layer_rewards）。
  // 取数失败只是这张卡不显示，不影响看板其它部分。
  let adventureReport: AdventureReport | null = null;
  try {
    if (cId) {
      const [stats, castle, claimed] = await Promise.all([
        getGameStats(cId),
        getCastleState(cId),
        getClaimedLayerRewards(cId),
      ]);
      adventureReport = buildAdventureReport(stats, castle.prosperity, claimed);
    }
  } catch {
    /* 忽略 */
  }

  /**
   * 首屏 4 张统计卡。
   *
   * theme 显式标注成 ClayCardTheme 而不是让它从字面量推断 —— 这里曾经数组少写
   * `as const`，theme 被宽化成 string 传进 FeltCard，而 FeltCard 当时有
   * `[key: string]: any`，于是 'rose'（THEME_MAP 里没有）一路编译通过，
   * 4 张卡里第 1 张静默变成白卡。类型标注在，护栏才在。
   */
  const statCards: { label: string; value: number; theme: ClayCardTheme }[] = [
    { label: '孩子积分', value: points, theme: 'pink' },
    { label: '发布任务', value: tasks, theme: 'blue' },
    { label: '完成次数', value: comps, theme: 'gold' },
    { label: '待审兑换', value: pending, theme: 'purple' },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
        <h1 className="page-title">爸爸妈妈看板 📊</h1>
        <ChildSwitcher />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {/*
         * ⚠️ 标签一律保持 **4 个汉字**。
         * 卡片在 4 列布局下内宽约 68px（text-sm ≈ 14px/字），5 个字必被折成两行，
         * 而且是「已发布任 / 务」这种**词中折断**，与相邻不折的卡片参差不齐。
         * 原先是「已发布任务」「待审核兑换」（5 字）→ 已各去掉一个字。
         */}
        {statCards.map((s) => (
          <FeltCard key={s.label} theme={s.theme} className="p-4 text-center">
            <div className="text-4xl font-black">{s.value}</div>
            <div className="text-sm opacity-90 mt-1">{s.label}</div>
          </FeltCard>
        ))}
      </div>

      {/* 👨‍👩‍👧 多娃对比 */}
      {allChildren.length > 1 && (
        <FeltCard theme="purple" className="mb-6 p-4">
          <h2 className="text-xl font-black text-[#5b4032] mb-3">👨‍👩‍👧 多娃对比</h2>
          <div className="space-y-3">
            {(() => {
              const maxPts = Math.max(...allChildren.map((c) => c.points), 1);
              const maxMokos = Math.max(...allChildren.map((c) => c.mokoCount), 1);
              return allChildren
                .sort((a, b) => b.points - a.points)
                .map((ch, i) => {
                  const isCurrent = ch.name === (childProfile?.name ?? '');
                  return (
                    <div
                      key={ch.name}
                      className={`${isCurrent ? 'bg-moko-purple/10 border-moko-purple/30' : 'bg-[#fdf3e7] border-[#f0dcc8]'} rounded-2xl p-3 border-2`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-[#5b4032]">
                          {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {ch.name}
                          {isCurrent && (
                            <span className="text-xs text-[#5b4032] ml-1">（当前查看）</span>
                          )}
                        </span>
                        <span className="text-xs text-[#6b5040]">🔥 {ch.streak} 天</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <div className="flex justify-between text-[11px] text-[#6b5040] mb-0.5">
                            <span>积分</span>
                            <span className="font-bold">{ch.points}</span>
                          </div>
                          <div className="h-2 bg-[#f0e2d3] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-moko-rose rounded-full"
                              style={{ width: `${(ch.points / maxPts) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[#6b5040] mb-0.5">
                            <span>萌可</span>
                            <span className="font-bold">{ch.mokoCount}</span>
                          </div>
                          <div className="h-2 bg-[#f0e2d3] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-moko-gold rounded-full"
                              style={{ width: `${(ch.mokoCount / maxMokos) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[#6b5040] mb-0.5">
                            <span>任务</span>
                            <span className="font-bold">
                              {ch.tasksDone}/{ch.tasksTotal}
                            </span>
                          </div>
                          <div className="h-2 bg-[#f0e2d3] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-moko-mint rounded-full"
                              style={{
                                width: ch.tasksTotal
                                  ? `${(ch.tasksDone / ch.tasksTotal) * 100}%`
                                  : '0%',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                });
            })()}
          </div>
        </FeltCard>
      )}

      {/* 今日学情摘要 */}
      {gameReport && <GameReportCard report={gameReport} />}

      {adventureReport && <AdventureReportCard report={adventureReport} />}

      {cId &&
        (() => {
          const subjects = [
            { name: '语文', done: todaySubj.语文, icon: '📕', color: 'bg-moko-rose' },
            { name: '数学', done: todaySubj.数学, icon: '🔢', color: 'bg-moko-blue' },
            { name: '英语', done: todaySubj.英语, icon: '🔤', color: 'bg-moko-yellow' },
          ];
          const doneCount = subjects.filter((s) => s.done).length;
          return (
            <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-moko-purple/20 mb-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-[#5b4032]">📋 今日学情</span>
                <span
                  className={`text-sm font-bold px-3 py-1 rounded-full ${todayDone ? 'bg-[#d9efe3] text-[#2f6b55]' : 'bg-[#f6e7d6] text-[#6b5040]'}`}
                >
                  {todayDone ? '今日已完成 🎉' : `${doneCount}/3 科已打卡`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {subjects.map((s) => (
                  <div
                    key={s.name}
                    className={`rounded-2xl p-3 text-center ${s.done ? s.color + ' text-white' : 'bg-[#fdf3e7] text-[#6b5040]'}`}
                  >
                    <div className="text-2xl mb-1">{s.done ? '✅' : s.icon}</div>
                    <div className="font-bold text-sm">{s.name}</div>
                    <div className="text-xs">{s.done ? '已打卡' : '未完成'}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      <FeltCard theme="purple" className="mt-6 p-4">
        <h2 className="text-xl font-bold text-[#5b4032] mb-2">💡 使用提示</h2>
        <ul className="list-disc list-inside text-[#6b5040] space-y-1">
          <li>孩子完成「今日一练」三科全对 → 自动打卡，解锁对应萌可 + 阳光能量</li>
          <li>三科全对 → 城堡繁荣度飙升，萌可开始产出星星币</li>
          <li>某天漏做 → 次日捣蛋萌可溜进城堡捣乱，可在下方「补作业」帮乐美把它们捉回去</li>
          <li>在「任务」发布学习任务，在「兑换」审核奖励，在「设置」改密码</li>
        </ul>
      </FeltCard>

      {/* 本周积分趋势图 */}
      {weeklyPoints.length > 0 && (
        <FeltCard theme="purple" className="mt-6 p-4">
          <h2 className="text-xl font-bold text-[#5b4032] mb-3">📈 本周积分趋势</h2>
          <div className="relative h-24">
            <svg viewBox="0 0 700 120" className="w-full h-full" preserveAspectRatio="none">
              {/* 网格线 */}
              {[0, 1, 2, 3].map((i) => (
                <line
                  key={i}
                  x1="0"
                  y1={30 + i * 20}
                  x2="700"
                  y2={30 + i * 20}
                  stroke="#f0e6ff"
                  strokeWidth="1"
                />
              ))}
              {/* 面积图 */}
              <path
                d={
                  'M' +
                  weeklyPoints
                    .map((p, i) => {
                      const x = 50 + (i * 600) / 6;
                      const maxPts = Math.max(...weeklyPoints.map((w) => w.points), 1);
                      const y = 110 - (p.points / maxPts) * 80;
                      return `${x},${y}`;
                    })
                    .join(' L') +
                  ' L' +
                  (50 + 600) +
                  ',110 L50,110 Z'
                }
                fill="url(#gradient)"
                opacity="0.3"
              />
              {/* 折线 */}
              <path
                d={
                  'M' +
                  weeklyPoints
                    .map((p, i) => {
                      const x = 50 + (i * 600) / 6;
                      const maxPts = Math.max(...weeklyPoints.map((w) => w.points), 1);
                      const y = 110 - (p.points / maxPts) * 80;
                      return `${x},${y}`;
                    })
                    .join(' L')
                }
                fill="none"
                stroke="#ee8f6b"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* 数据点 */}
              {weeklyPoints.map((p, i) => {
                const x = 50 + (i * 600) / 6;
                const maxPts = Math.max(...weeklyPoints.map((w) => w.points), 1);
                const y = 110 - (p.points / maxPts) * 80;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="5" fill="#ee8f6b" stroke="white" strokeWidth="2" />
                    <text
                      x={x}
                      y={125}
                      textAnchor="middle"
                      className="text-[10px]"
                      fill="#9CA3AF"
                      fontSize="10"
                    >
                      {p.day.slice(5)}
                    </text>
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      className="text-[10px]"
                      fill="#ee8f6b"
                      fontSize="10"
                      fontWeight="bold"
                    >
                      {p.points}
                    </text>
                  </g>
                );
              })}
              <defs>
                <linearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ee8f6b" />
                  <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="flex justify-between text-[10px] text-[#6b5040] mt-1">
            <span>7 天前</span>
            <span>今天</span>
          </div>
        </FeltCard>
      )}

      {/* ⏳ 时光沙漏申请审批 */}
      {timeglassRequests.length > 0 && (
        <TimeGlassApproveList requests={timeglassRequests} childId={cId!} />
      )}
    </div>
  );
}
