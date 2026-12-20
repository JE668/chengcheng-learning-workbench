import Link from 'next/link';
import Image from 'next/image';
import { games, mokoChars } from '@/lib/moko';
import GameBestBadge from '@/components/GameBestBadge';
import { ClayCard } from '@/components/design-system';

export default function GamesPage() {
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
                  className="h-24 w-24 rounded-full border-4 border-amber-200/80 bg-white/90 object-cover shadow-xl transition group-hover:-rotate-3 group-hover:scale-105 md:h-32 md:w-32"
                />
                <span className="rounded-full bg-moko-yellow px-5 py-3 text-sm font-black text-[#3d1d5c] shadow-lg transition group-hover:translate-x-1">
                  进铺开工 →
                </span>
              </div>
            </div>
          </Link>
        ))}
      <Link
        href="/games/quest"
        data-testid="quest-entry"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">🧭 今日三关</div>
            <div className="text-sm opacity-90">三科各一关，接着跑；跑完三关盖一枚徽章</div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <Link
        href="/growth"
        data-testid="growth-entry"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">📒 成长册</div>
            <div className="text-sm opacity-90">
              每个游戏练了几局、最高多少分、最近五次有没有进步
            </div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <Link
        href="/games/adventure"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-moko-purple to-moko-violet text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">🗺️ 萌可冒险地图</div>
            <div className="text-sm opacity-90">沿路闯关，城堡越繁荣解锁越多关卡！</div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <Link
        href="/story"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">📜 萌可剧情 · 捕捉萌可</div>
            <div className="text-sm opacity-90">跟着乐美公主的故事，一集一集把萌可接回城堡！</div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <Link
        href="/pinyin-quest"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">🎧 拼音闯关 · 五关大冒险</div>
            <div className="text-sm opacity-90">
              五关三门：听辨、拼词、擂台，三扇门各拿一星开下一关
            </div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <Link
        href="/xiangqi"
        className="block mb-6 rounded-2xl p-4 bg-gradient-to-r from-red-700 to-amber-600 text-white shadow-lg hover:scale-[1.02] transition"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black">🀄 象棋学堂 · 从走法到杀法</div>
            <div className="text-sm opacity-90">
              走法、记谱、开局、战术、杀法，一步一步摆给你看，再自己上手解
            </div>
          </div>
          <div className="text-3xl">➡️</div>
        </div>
      </Link>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {games
          .filter((g) => g.id !== 'hanzi-signshop')
          .map((g) => (
            <ClayCard key={g.id} theme="violet" className="flex flex-col" href={`/games/${g.id}`}>
              <div className="flex-1 flex flex-col">
                <Image
                  src={mokoChars[g.mokoKey]?.img || '/moko/lemei.webp'}
                  alt={g.title}
                  width={128}
                  height={128}
                  className="w-24 h-24 md:w-32 md:h-32 object-cover rounded-2xl border-4 border-white/40 shadow mb-3"
                />
                <h3 className="text-xl md:text-2xl font-extrabold text-violet-900 drop-shadow">
                  {g.title}
                </h3>
                <p className="text-sm md:text-base opacity-90 mt-1 font-medium">
                  {g.desc} · {g.difficulty}
                </p>
              </div>
              <GameBestBadge gameId={g.id} />
            </ClayCard>
          ))}
      </div>
    </div>
  );
}
