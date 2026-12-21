import Link from 'next/link';
import Image from 'next/image';
import { games, mokoChars } from '@/lib/moko';
import GamesCatalog from './GamesCatalog';
import QuestEntry from './QuestEntry';

const ENTRIES = [
  {
    href: '/growth',
    testid: 'growth-entry',
    icon: '📒',
    title: '成长册',
    sub: '练了几局、有没有进步',
    bg: 'from-emerald-700 to-emerald-800',
  },
  {
    href: '/games/adventure',
    testid: 'adventure-entry',
    icon: '🗺️',
    title: '冒险地图',
    sub: '沿路闯关，解锁城堡',
    bg: 'from-violet-700 to-purple-800',
  },
  {
    href: '/story',
    testid: 'story-entry',
    icon: '📜',
    title: '萌可剧情',
    sub: '一集一集接回萌可',
    bg: 'from-amber-700 to-orange-800',
  },
  {
    href: '/pinyin-quest',
    testid: 'pinyin-entry',
    icon: '🎧',
    title: '拼音闯关',
    sub: '听辨 · 拼词 · 擂台',
    bg: 'from-violet-700 to-fuchsia-800',
  },
  {
    href: '/xiangqi',
    testid: 'xiangqi-entry',
    icon: '🀄',
    title: '象棋学堂',
    sub: '走法 · 记谱 · 杀法',
    bg: 'from-red-800 to-rose-900',
  },
];

export default function GamesPage() {
  // 交给客户端的只有可序列化数据：头像在这里拼好，客户端组件不用碰 mokoChars
  const catalog = games
    .filter((g) => g.id !== 'hanzi-signshop')
    .map((g) => ({
      id: g.id,
      title: g.title,
      subject: g.subject,
      difficulty: g.difficulty,
      desc: g.desc,
      img: mokoChars[g.mokoKey]?.img || '/moko/lemei.webp',
    }));
  // 本页是服务端组件，而最佳成绩存在 localStorage（客户端专属，见 lib/game-difficulty.ts）。
  // 原实现在这里调用 getGameBest()，该函数开头 `if (typeof window === 'undefined') return 0`
  // 会让 SSR 恒得 0 → badge 恒为 undefined → **角标永远不显示**。
  // （原页面里的 gameBests Map 从头到尾没被读取，是一段死代码。）
  //
  // 正确做法：把读取放进客户端组件 GameBestBadge，由它在水合完成后渲染，
  // 这样 SSR 与客户端首帧一致（无 hydration mismatch），随后补上角标。
  return (
    <div className="max-w-4xl mx-auto fade-up">
      <h1 className="page-title mb-2">萌可游戏乐园 🎮</h1>
      <p className="text-gray-600 mb-4">完成学习后来玩游戏吧！游戏也有积分奖励哦~</p>
      {games
        .filter((g) => g.id === 'hanzi-signshop')
        .map((g) => (
          <Link
            key={g.id}
            href={`/games/${g.id}`}
            className="group relative mb-6 block overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#24174d] via-[#4b2a78] to-[#b34d77] p-6 text-white shadow-2xl transition hover:scale-[1.01] md:p-8"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                background:
                  'radial-gradient(circle at 82% 28%, rgba(255,214,130,0.45), transparent 24%), radial-gradient(circle at 12% 82%, rgba(255,133,184,0.35), transparent 32%)',
              }}
            />
            <div className="relative flex flex-col items-start gap-5 md:flex-row md:items-center md:justify-between">
              <div className="max-w-lg">
                <span className="inline-block rounded-full bg-amber-300/90 px-3 py-1 text-[11px] font-black tracking-[0.18em] text-[#3d1d5c]">
                  全新 Game-Anything 风格 · 沉浸式经营小游戏
                </span>
                <h2 className="mt-3 font-serif text-3xl font-black tracking-wide text-amber-100 drop-shadow md:text-5xl">
                  {g.title}
                </h2>
                <p className="mt-2 text-sm font-bold leading-relaxed text-white/85 md:text-base">
                  {g.desc}
                </p>
                <p className="mt-3 inline-block rounded-xl bg-black/20 px-3 py-1 text-xs font-bold text-amber-100/90">
                  看订单 · 拼偏旁 · 刷墨挂牌 · 守住灯笼
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <Image
                  src={mokoChars[g.mokoKey]?.img || '/moko/hopeping.webp'}
                  alt={g.title}
                  width={144}
                  height={144}
                  loading="eager"
                  fetchPriority="high"
                  className="h-24 w-24 rounded-full border-4 border-amber-200/80 bg-white/90 object-cover shadow-xl transition group-hover:-rotate-3 group-hover:scale-105 md:h-32 md:w-32"
                />
                <span className="rounded-full bg-moko-yellow px-5 py-3 text-sm font-black text-[#3d1d5c] shadow-lg transition group-hover:translate-x-1">
                  进铺开工 →
                </span>
              </div>
            </div>
          </Link>
        ))}
      <section
        data-testid="games-entries"
        aria-label="专区入口"
        className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3"
      >
        <QuestEntry />
        {ENTRIES.map((e) => (
          <Link
            key={e.href}
            href={e.href}
            data-testid={e.testid}
            className={
              'group relative flex min-h-[6.25rem] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-3.5 text-white shadow-lg ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:shadow-xl ' +
              e.bg
            }
          >
            <span className="flex items-center justify-between">
              <span className="text-2xl" aria-hidden>
                {e.icon}
              </span>
              <span
                aria-hidden
                className="text-sm font-black transition group-hover:translate-x-0.5"
              >
                →
              </span>
            </span>
            <span className="mt-2 block">
              <span className="block text-base font-black leading-tight">{e.title}</span>
              <span className="mt-1 block text-[11px] font-bold leading-snug text-white">
                {e.sub}
              </span>
            </span>
          </Link>
        ))}
      </section>
      <GamesCatalog games={catalog} />
    </div>
  );
}
