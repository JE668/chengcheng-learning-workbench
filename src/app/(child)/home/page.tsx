import { getCurrentUser } from '@/lib/auth';
import { getDb, getChildPoints } from '@/lib/db';
import { getCastleState } from '@/lib/castle';
import { getTodayPractice } from '@/lib/daily-practice';
import { getWeakestKnowledgePoint } from '@/lib/mastery-store';
import { getModuleProgressAll } from '@/lib/progress-store';
import Image from 'next/image';
import Link from 'next/link';
import { dateStr, LOCAL_DAY_COL } from '@/lib/date';
import { CheckinPanel, HarvestBtn } from '@/components/castle-client';
import { GuideModal } from '@/components/GuideModal';
import { MokoGroupBg } from '@/components/moko-bg';
import { MokoCarousel } from '@/components/MokoCarousel';
import { MokoAvatar } from '@/components/MokoAvatar';
import { MokoIsland, type MokoIslandItem } from '@/components/MokoIsland';
import { MOKO_NAV_ENTRIES } from '@/lib/moko-nav-mapping';
import { ClayCard, ClayButton } from '@/components/design-system';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child') return null;
  const db = getDb();

  const todayStr = dateStr();
  // 并行拉取，减少串行等待（首页加载提速）
  const first = await Promise.all([
    getChildPoints(user.id),
    getCastleState(user.id),
    getTodayPractice(user.id, false),
    db.execute({
      sql: `SELECT t.id, t.title, t.subject, t.points
            FROM tasks t
            LEFT JOIN completions c ON c.task_id = t.id AND c.child_id = ?
            WHERE c.task_id IS NULL
              AND (t.assigned_to IS NULL OR t.assigned_to = ?)
            ORDER BY t.created_at DESC LIMIT 5`,
      args: [user.id, user.id],
    }),
    getModuleProgressAll(user.id),
    // 下面两条统计同样只依赖 user.id / todayStr，与上面五组无先后关系，
    // 一并并行发出（原先它们各自 await，等于在首批之后又串了两轮往返）。
    db.execute({
      sql: 'SELECT subject FROM daily_checkins WHERE child_id = ? AND day = ? AND status = ?',
      args: [user.id, todayStr, 'confirmed'],
    }),
    db.execute({
      sql:
        'SELECT DISTINCT source FROM completions WHERE child_id = ? AND ' +
        LOCAL_DAY_COL +
        ' = ? AND source IS NOT NULL',
      args: [user.id, todayStr],
    }),
    // 掌握度是增强推荐：旧库/迁移短暂失败时首页仍必须完整可用。
    getWeakestKnowledgePoint(user.id).catch(() => null),
  ]);
  const [points, castle, practice, taskRes, modProg, todayCheckins, todayGamesRes, weakestMastery] =
    first;
  // 今日已学模块（last_played 是 epoch ms，取今天 00:00 以后的）
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayModules = modProg.filter((p) => p.lastPlayed >= todayStart.getTime());
  const todayStars = todayModules.reduce((sum, p) => sum + p.stars, 0);
  const practiceDone = practice.completed;
  const checkedSubjects = new Set(todayCheckins.rows.map((r) => String(r.subject)));
  const playedGames = todayGamesRes.rows.length;

  const ownedCount = castle.gallery.filter((g) => g.owned).length;
  const totalMoko = castle.gallery.length;
  const carouselItems = castle.gallery
    .filter((g) => g.owned)
    .map((g) => ({ img: g.img, name: g.name }));
  const pendingTasks = taskRes.rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    subject: String(r.subject),
    points: Number(r.points),
  }));

  const stats = [
    { label: '我的积分', value: points, icon: '🏅', theme: 'candy-love' as const, href: '/record' },
    {
      label: '阳光能量',
      value: castle.sunlight,
      icon: '☀️',
      theme: 'candy-joy' as const,
      href: '/castle',
    },
    {
      label: '星星币',
      value: castle.starCoins,
      icon: '⭐',
      theme: 'candy-joy' as const,
      href: '/shop',
    },
    {
      label: '萌可图鉴',
      value: `${totalMoko} 种`,
      icon: '🧸',
      theme: 'candy-wisdom' as const,
      href: '/castle',
    },
    {
      label: '城堡繁荣度',
      value: castle.prosperity,
      icon: '🏰',
      theme: 'candy-brave' as const,
      href: '/castle',
    },
  ];

  // Claymorphism 萌可家族（6 只软糖色学科萌可）
  const MOKO_FAMILY = [
    {
      key: 'love',
      name: '爱心萌可',
      subject: '语文',
      theme: 'candy-love' as const,
      href: '/study/chinese',
    },
    {
      key: 'wisdom',
      name: '睿智萌可',
      subject: '故事',
      theme: 'candy-wisdom' as const,
      href: '/story',
    },
    {
      key: 'brave',
      name: '勇气萌可',
      subject: '数学',
      theme: 'candy-brave' as const,
      href: '/study/math',
    },
    {
      key: 'joy',
      name: '唱唱萌可',
      subject: '英语',
      theme: 'candy-joy' as const,
      href: '/study/english',
    },
    {
      key: 'nature',
      name: '自然萌可',
      subject: '成就',
      theme: 'candy-nature' as const,
      href: '/castle',
    },
    {
      key: 'magic',
      name: '魔法萌可',
      subject: '商店',
      theme: 'candy-magic' as const,
      href: '/shop',
    },
  ];

  // 萌可灵动岛推荐：基于今日进度生成个性化推荐
  const islandItems: MokoIslandItem[] = [];

  // 推荐 0：先接住最近 30 天最需要补的知识点，再展示日常进度提醒。
  if (weakestMastery) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/study')!;
    islandItems.push({
      href: weakestMastery.point.href,
      label: '掌握度练习',
      moko: moko.moko,
      line: `${weakestMastery.point.label}掌握度 ${weakestMastery.mastery}%，用 3 分钟再练一练吧！`,
    });
  }
  // 推荐 1：今日一练未完成的学科
  if (!practiceDone) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/daily-practice')!;
    const incompleteSubjects = ['语文', '数学', '英语'].filter((s) => !checkedSubjects.has(s));
    islandItems.push({
      href: '/daily-practice',
      label: '萌可闯关',
      moko: moko.moko,
      line: incompleteSubjects.length
        ? `「${incompleteSubjects.join('、')}」还没练，继续吗？`
        : '今天练得真好！明天再来挑战～',
    });
  }
  // 推荐 2：今日已学模块的复习提示
  if (todayModules.length > 0) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/study')!;
    islandItems.push({
      href: '/study',
      label: '萌可学堂',
      moko: moko.moko,
      line: `今天学了 ${todayModules.length} 个模块，${todayStars} 颗星，去复习一下吧！`,
    });
  }
  // 推荐 3：未完成的待办任务
  if (pendingTasks.length > 0) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/my-tasks')!;
    islandItems.push({
      href: '/my-tasks',
      label: '我的任务',
      moko: moko.moko,
      line: `有 ${pendingTasks.length} 个任务等你完成哦！`,
    });
  }
  // 推荐 4：城堡有新活动
  if (castle.prosperity < 100) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/castle')!;
    islandItems.push({
      href: '/castle',
      label: '萌可城堡',
      moko: moko.moko,
      line: `城堡繁荣度 ${castle.prosperity}%，一起建设吧！`,
    });
  }
  // 推荐 5：如果已完成今日一练，推荐试试算法学院
  if (practiceDone) {
    const moko = MOKO_NAV_ENTRIES.find((e) => e.href === '/algorithm')!;
    if (!islandItems.some((item) => item.href === '/algorithm')) {
      islandItems.push({
        href: '/algorithm',
        label: '萌可算法',
        moko: moko.moko,
        line: '想学「速算魔法」吗？让萌可教你巧算技巧！',
      });
    }
  }

  return (
    <div className="relative max-w-4xl mx-auto min-h-screen fade-up">
      <MokoGroupBg />
      {/* 顶部问候 */}
      <ClayCard
        theme="pink"
        className="flex items-center gap-5 mb-6 bg-gradient-to-r from-moko-pink to-moko-rose text-white"
      >
        <Image
          src="/moko/lemei.webp"
          alt="乐美"
          width={96}
          height={96}
          className="w-24 h-24 rounded-full border-4 border-white shadow object-cover"
        />
        <div>
          <h1 className="text-3xl font-black">你好呀，{user.displayName}！</h1>
          <p className="text-lg opacity-90">今天也要和萌可们一起加油学习哦～</p>
        </div>
      </ClayCard>

      {/* 萌可灵动岛 —— 个性化推荐 */}
      {islandItems.length > 0 && <MokoIsland items={islandItems} />}

      {/* 萌可旋转木马 */}
      <MokoCarousel items={carouselItems} />

      {/* Claymorphism 萌可家族 —— 6 只软糖色学科萌可 */}
      <h2 className="section-title mb-3">🍬 萌可家族</h2>
      <div className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-8">
        {MOKO_FAMILY.map((m) => (
          <ClayCard key={m.key} theme={m.theme} className="p-3 text-center hoverable" href={m.href}>
            <Image
              src={`/mokos/${m.key}.svg`}
              alt={m.name}
              width={80}
              height={96}
              loading="lazy"
              className="mx-auto mb-1"
            />
            <div className="text-xs font-black">{m.name}</div>
            <div className="text-[10px] opacity-70">{m.subject}</div>
          </ClayCard>
        ))}
      </div>

      {/* 数据大板 */}
      <h2 className="section-title mb-3">我的成长看板 📊</h2>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-8">
        {stats.map((s) => (
          <ClayCard
            key={s.label}
            theme={s.theme}
            className="p-4 text-center hoverable cursor-pointer"
            href={s.href}
          >
            <div className="text-3xl mb-1">{s.icon}</div>
            <div className="text-2xl font-black leading-tight">{s.value}</div>
            <div className="text-xs opacity-90 mt-1">{s.label} ›</div>
          </ClayCard>
        ))}
      </div>

      {/* 今日学习进度 */}
      {todayModules.length > 0 && (
        <ClayCard theme="violet" className="p-4 mb-6 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-moko-violet">
              📚 今日已学 {todayModules.length} 个模块
            </span>
            <span className="text-sm font-bold text-moko-gold">⭐ {todayStars}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {todayModules.slice(0, 8).map((m) => (
              <span
                key={m.subject + m.moduleKey}
                className="px-2 py-1 rounded-full bg-moko-purple/10 text-moko-violet text-xs font-bold"
              >
                {m.subject === 'chinese' ? '📖' : m.subject === 'math' ? '🔢' : '🔤'} {m.moduleKey}{' '}
                {'⭐'.repeat(m.stars)}
              </span>
            ))}
          </div>
        </ClayCard>
      )}

      {/* 今日一练 · 三科打卡（合并卡片：状态 + 入口合一） */}
      <ClayCard className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="section-title">🎯 今日一练 · 三科打卡</h2>
          <span className="text-sm text-gray-500">每科 3 题全对，自动完成该科打卡 🌟</span>
        </div>
        <CheckinPanel initial={castle.checkins} />
        <div className="mt-3">
          {practice.completed ? (
            <div className="flex items-center justify-between">
              <div className="text-moko-rose font-bold">
                今天已完成啦 🌟（已连续 {practice.practiceStreak} 天）
              </div>
              <Link href="/daily-practice" className="text-sm font-bold text-moko-rose">
                查看 ›
              </Link>
            </div>
          ) : (
            <ClayButton variant="gold" size="xl" fullWidth href="/daily-practice">
              ▶ 开始今日一练（语文 · 数学 · 英语）
            </ClayButton>
          )}
        </div>
        <div className="mt-3 text-xs text-gray-500">
          再坚持 {practice.nextMilestone} 天，解锁一只新萌可入驻城堡 🧸
        </div>
      </ClayCard>

      {/* 我的任务（家长布置，孩子端即时可见） */}
      <ClayCard className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="section-title">📝 我的任务</h2>
          <Link href="/my-tasks" className="text-sm font-bold text-moko-rose">
            全部 ›
          </Link>
        </div>
        {pendingTasks.length === 0 ? (
          <p className="text-gray-500 text-sm">暂时没有新任务，去「每日一练」练一练吧～</p>
        ) : (
          <ul className="space-y-2">
            {pendingTasks.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between bg-white/60 rounded-2xl px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="text-2xl">
                    {t.subject === '语文'
                      ? '📕'
                      : t.subject === '数学'
                        ? '🔢'
                        : t.subject === '英语'
                          ? '🔤'
                          : '📝'}
                  </span>
                  <span className="font-bold text-moko-violet">{t.title}</span>
                </div>
                <span className="text-sm text-moko-rose font-black">+{t.points} 🏅</span>
              </li>
            ))}
          </ul>
        )}
      </ClayCard>

      {/* 城堡快览 + 快捷入口 */}
      <div className="grid md:grid-cols-2 gap-6">
        <ClayCard theme="violet" className="bg-gradient-to-br from-indigo-50 to-purple-50">
          <div className="flex items-center justify-between mb-3">
            <h2 className="section-title">🏰 萌可城堡</h2>
            <Link href="/castle" className="text-sm font-bold text-moko-rose">
              进入 ›
            </Link>
          </div>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm text-gray-600">繁荣度</span>
            <div className="flex-1 h-3 rounded-full bg-white/70 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-moko-yellow to-moko-rose"
                style={{ width: `${Math.min(100, castle.prosperity * 4)}%` }}
              />
            </div>
            <span className="text-sm font-bold text-moko-violet">{castle.prosperity}</span>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {castle.residents.slice(0, 6).map((r) => (
              <MokoAvatar
                key={r.key}
                img={r.img}
                emoji={r.emoji}
                name={r.name}
                size={48}
                className="rounded-full"
              />
            ))}
            {castle.residents.length === 0 && (
              <span className="text-sm text-gray-500">还没有萌可入驻，快去打卡吧！</span>
            )}
            {castle.troublemakers.length > 0 && (
              <p className="text-sm text-red-500 font-semibold mb-2">
                ⚠️ {castle.troublemakers.length}{' '}
                只捣蛋萌可溜进城堡！快用魔法喷雾和乐美一起把它们捉回去～
              </p>
            )}
            <HarvestBtn
              info={{
                harvestableStars: castle.harvestableStars,
                friendTotal: castle.friendTotal,
                friendHarvestedToday: castle.friendHarvestedToday,
              }}
            />
          </div>
        </ClayCard>

        <ClayCard>
          <h2 className="section-title mb-1">🚀 按顺序做，资源越来越多！</h2>
          <p className="text-xs text-gray-400 mb-3">从上往下点，每一步都能攒到东西～</p>
          <div className="space-y-2">
            {/* ① 今日一练：积分+阳光+捕捉券+萌可 */}
            <Link
              href="/daily-practice"
              className="flex items-center gap-3 rounded-2xl p-3 shadow border-2 border-candy-joy/30 bg-candy-joy/5 hover:border-candy-joy transition active:scale-95"
            >
              <span className="text-2xl">①🎯</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-moko-violet">
                  {practiceDone ? '做今日一练（已完成 ✓）' : '做今日一练'}
                </div>
                <div className="text-xs text-gray-500">
                  {checkedSubjects.size > 0
                    ? `已打卡 ${checkedSubjects.size}/3 科`
                    : '积分 +10/科 · 阳光 +1/科 · 捕捉券 +1/科 · 萌可入驻'}
                </div>
              </div>
              <span className="text-xs text-gray-400">›</span>
            </Link>
            {/* ② 学习：模块星 */}
            <Link
              href="/study"
              className="flex items-center gap-3 rounded-2xl p-3 shadow border-2 border-candy-love/30 bg-candy-love/5 hover:border-candy-love transition active:scale-95"
            >
              <span className="text-2xl">②📚</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-moko-violet">
                  {todayModules.length > 0
                    ? `去学习（已练 ${todayModules.length} 个模块）`
                    : '去学习'}
                </div>
                <div className="text-xs text-gray-500">做模块练习拿 ⭐学习星（解锁萌可剧情）</div>
              </div>
              <span className="text-xs text-gray-400">›</span>
            </Link>
            {/* ③ 游戏：积分 */}
            <Link
              href="/games"
              className="flex items-center gap-3 rounded-2xl p-3 shadow border-2 border-candy-brave/30 bg-candy-brave/5 hover:border-candy-brave transition active:scale-95"
            >
              <span className="text-2xl">③🎮</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-moko-violet">
                  {playedGames > 0 ? `玩游戏（已玩 ${playedGames} 款）` : '玩游戏'}
                </div>
                <div className="text-xs text-gray-500">得分就是积分，每天每款 1 次</div>
              </div>
              <span className="text-xs text-gray-400">›</span>
            </Link>
            {/* ④ 捕捉萌可：积分+城堡萌可 */}
            <Link
              href="/story"
              className="flex items-center gap-3 rounded-2xl p-3 shadow border-2 border-candy-nature/30 bg-candy-nature/5 hover:border-candy-nature transition active:scale-95"
            >
              <span className="text-2xl">④📜</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-moko-violet">捕捉萌可</div>
                <div className="text-xs text-gray-500">
                  积分 +10/只 · 萌可入驻城堡（第 2 集起耗捕捉券）
                </div>
              </div>
              <span className="text-xs text-gray-400">›</span>
            </Link>
            {/* ⑤ 城堡收获：星星币 */}
            <Link
              href="/castle"
              className="flex items-center gap-3 rounded-2xl p-3 shadow border-2 border-candy-wisdom/30 bg-candy-wisdom/5 hover:border-candy-wisdom transition active:scale-95"
            >
              <span className="text-2xl">⑤🏰</span>
              <div className="flex-1 min-w-0">
                <div className="font-black text-moko-violet">城堡收获</div>
                <div className="text-xs text-gray-500">好朋友萌可每天送 ⭐星星币 +5/只</div>
              </div>
              <span className="text-xs text-gray-400">›</span>
            </Link>
            {/* ⑥ 兑换：花资源 */}
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/shop"
                className="flex items-center gap-2 rounded-2xl p-3 shadow border-2 border-candy-joy/30 bg-white hover:border-candy-joy transition active:scale-95"
              >
                <span className="text-xl">🛍️</span>
                <div className="min-w-0">
                  <div className="font-bold text-moko-violet text-sm">花星星币</div>
                  <div className="text-[10px] text-gray-400">去商城</div>
                </div>
              </Link>
              <Link
                href="/record"
                className="flex items-center gap-2 rounded-2xl p-3 shadow border-2 border-candy-magic/30 bg-white hover:border-candy-magic transition active:scale-95"
              >
                <span className="text-xl">📊</span>
                <div className="min-w-0">
                  <div className="font-bold text-moko-violet text-sm">资源明细</div>
                  <div className="text-[10px] text-gray-400">看怎么来的</div>
                </div>
              </Link>
            </div>
            {/* 攻略说明 */}
            <GuideModal
              className="w-full rounded-2xl p-3 shadow border-2 border-candy-magic/30 bg-candy-magic/5 hover:border-candy-magic transition active:scale-95 text-center text-moko-cyan font-bold text-sm cursor-pointer"
              trigger="📖 看攻略：积分/星星币怎么攒？花在哪里？"
            />
          </div>
        </ClayCard>
      </div>
    </div>
  );
}
