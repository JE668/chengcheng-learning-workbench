'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import GameBestBadge from '@/components/GameBestBadge';
import { ClayCard } from '@/components/design-system';
import { useMountEffect } from '@/lib/use-mount-effect';
import { readRunLog } from '@/lib/game-weekly';
import { getGameStats } from '@/lib/game-difficulty';
import { getRecentResults } from '@/lib/ga-engine';
import RecentSpark from '@/components/games/RecentSpark';
import TodayPick from './TodayPick';
import {
  CATALOG_SUBJECTS,
  filterCatalog,
  normalizeQuery,
  recentPlayed,
  subjectCounts,
  type CatalogGame,
  type RecentPlay,
} from '@/lib/game-catalog';

type RecentCard = RecentPlay & { scores: number[] };

/**
 * 乐园目录：学科筛选 + 搜索 + 「接着玩」。
 * SSR 首帧必须是「全部 + 无搜索词 + 无最近记录」（localStorage 只在挂载后读），
 * 这样水合前后 DOM 一致，也不会把平铺的 46 张卡在首帧藏起来。
 */
export default function GamesCatalog({ games }: { games: CatalogGame[] }) {
  const [subject, setSubject] = useState<string>('全部');
  const [query, setQuery] = useState('');
  const [unplayedOnly, setUnplayedOnly] = useState(false);
  // 已玩过的 gameId（闯关流水 ∪ 难度档位里记的局数），挂载后才读
  const [played, setPlayed] = useState<string[]>([]);
  const [recent, setRecent] = useState<RecentCard[]>([]);

  useMountEffect(() => {
    // games 是服务端传来的静态目录，整个页面生命周期不会变
    const log = readRunLog();
    const ids = new Set(log.map((e) => e.gameId));
    for (const g of games) {
      if (getGameStats(g.id).plays > 0) ids.add(g.id);
    }
    setPlayed(Array.from(ids));
    setRecent(
      recentPlayed(log, games, 4).map((p) => ({ ...p, scores: getRecentResults(p.game.id) }))
    );
  });

  const counts = useMemo(() => subjectCounts(games), [games]);
  const playedSet = useMemo(() => new Set(played), [played]);
  const unplayedTotal = useMemo(
    () => games.filter((g) => !playedSet.has(g.id)).length,
    [games, playedSet]
  );
  const list = useMemo(
    () => filterCatalog(games, subject, query, { unplayedOnly, played: playedSet }),
    [games, subject, query, unplayedOnly, playedSet]
  );
  const narrowed = subject !== '全部' || normalizeQuery(query) !== '' || unplayedOnly;
  const shown = CATALOG_SUBJECTS.filter((s) => s === '全部' || (counts[s] ?? 0) > 0);
  const clearFilters = () => {
    setSubject('全部');
    setQuery('');
    setUnplayedOnly(false);
  };

  return (
    <>
      <TodayPick games={games} />
      <section
        data-testid="games-catalog"
        className="mb-5 rounded-[1.6rem] bg-[#191340] bg-[radial-gradient(120%_90%_at_50%_0%,#3d2a7a_0%,#241a55_55%,#191340_100%)] p-3.5 text-white shadow-xl ring-1 ring-white/10"
      >
        <div className="flex items-center gap-2">
          <input
            data-testid="games-search"
            aria-label="搜索游戏"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜游戏名或知识点，比如 数独、声调"
            className="min-w-0 flex-1 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-bold text-white outline-none ring-1 ring-white/25 placeholder:text-white/60 focus:ring-2 focus:ring-amber-300"
          />
          {query !== '' && (
            <button
              type="button"
              data-testid="games-search-clear"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="shrink-0 rounded-xl bg-white/15 px-3 py-2.5 text-sm font-black text-white hover:bg-white/25"
            >
              ✕
            </button>
          )}
        </div>
        <div role="group" aria-label="按学科筛选" className="mt-3 flex flex-wrap gap-1.5">
          {shown.map((s) => {
            const active = subject === s;
            return (
              <button
                key={s}
                type="button"
                data-testid={'games-chip-' + s}
                data-active={active ? '1' : '0'}
                aria-pressed={active}
                onClick={() => setSubject(s)}
                className={
                  'rounded-full px-3 py-1.5 text-xs font-black transition ' +
                  (active
                    ? 'bg-amber-300 text-[#3d1d5c] shadow'
                    : 'bg-white/15 text-white hover:bg-white/25')
                }
              >
                {s}
                <span className="ml-1 text-[10px] font-bold tabular-nums opacity-80">
                  {counts[s] ?? 0}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            data-testid="games-unplayed"
            data-active={unplayedOnly ? '1' : '0'}
            aria-pressed={unplayedOnly}
            onClick={() => setUnplayedOnly((v) => !v)}
            className={
              'ml-auto rounded-full px-3 py-1.5 text-xs font-black transition ' +
              (unplayedOnly
                ? 'bg-amber-300 text-[#3d1d5c] shadow'
                : 'bg-[#191340] text-white ring-1 ring-amber-300 hover:bg-white/25')
            }
          >
            🎯 没玩过
            {played.length > 0 && (
              <span className="ml-1 text-[10px] font-bold tabular-nums opacity-80">
                {unplayedTotal}
              </span>
            )}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p data-testid="games-count" className="text-xs font-bold text-amber-100">
            {narrowed ? '找到 ' + list.length + ' 个游戏' : '共 ' + games.length + ' 个游戏'}
          </p>
          {narrowed && (
            <button
              type="button"
              data-testid="games-reset"
              onClick={clearFilters}
              className="rounded-full bg-amber-300 px-3 py-1 text-[11px] font-black text-[#3d1d5c] shadow transition hover:scale-[1.03]"
            >
              清除筛选
            </button>
          )}
        </div>
      </section>

      {!narrowed && recent.length > 0 && (
        <section data-testid="games-recent" className="mb-5">
          <h2 className="mb-2 text-base font-black text-[#3d1d5c]">🕘 接着玩</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recent.map((r) => (
              <Link
                key={r.game.id}
                href={'/games/' + r.game.id}
                data-testid={'games-recent-' + r.game.id}
                className="flex min-w-[10.5rem] shrink-0 items-center gap-2 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-[#3d1d5c]/10 transition hover:shadow-md"
              >
                <Image
                  src={r.game.img}
                  alt=""
                  width={44}
                  height={44}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-black text-[#3d1d5c]">
                    {r.game.title}
                  </span>
                  <span className="block text-[11px] font-bold text-gray-600">
                    {'上次 ' + r.score + ' 分'}
                    {r.total > 0 ? ' · 对 ' + r.correct + '/' + r.total : ''}
                  </span>
                  <RecentSpark scores={r.scores} className="mt-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {list.length > 0 ? (
        <div>
          <h2 className="mb-2 text-base font-black text-[#3d1d5c]">
            {narrowed ? '符合条件的小游戏' : '全部小游戏'}
          </h2>
          <div
            data-testid="games-grid"
            className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          >
            {list.map((g) => (
              <ClayCard key={g.id} theme="violet" className="flex flex-col" href={'/games/' + g.id}>
                <div
                  data-testid={'games-card-' + g.id}
                  data-subject={g.subject}
                  className="flex flex-1 flex-col"
                >
                  <Image
                    src={g.img}
                    alt={g.title}
                    width={128}
                    height={128}
                    className="mb-3 h-24 w-24 rounded-2xl border-4 border-white/40 object-cover shadow md:h-32 md:w-32"
                  />
                  <span className="mb-1 inline-block w-fit rounded-full bg-[#3d1d5c] px-2 py-0.5 text-[10px] font-black text-amber-100">
                    {g.subject}
                  </span>
                  <h3 className="text-xl font-extrabold text-violet-900 drop-shadow md:text-2xl">
                    {g.title}
                  </h3>
                  <p className="mt-1 text-sm font-medium opacity-90 md:text-base">
                    {g.desc} · {g.difficulty}
                  </p>
                </div>
                <GameBestBadge gameId={g.id} />
              </ClayCard>
            ))}
          </div>
        </div>
      ) : (
        <div
          data-testid="games-empty"
          className="rounded-[1.6rem] bg-white p-8 text-center shadow-sm ring-1 ring-[#3d1d5c]/10"
        >
          <p className="text-4xl" aria-hidden>
            🔍
          </p>
          <p className="mt-2 text-base font-black text-[#3d1d5c]">
            {unplayedOnly && normalizeQuery(query) === '' ? '这一边都玩过了' : '没找到匹配的游戏'}
          </p>
          <p className="mt-1 text-sm font-medium text-gray-600">
            {unplayedOnly && normalizeQuery(query) === ''
              ? '把「没玩过」关掉，或者点清除筛选，再挑一关练练。'
              : '换个词试试，或者清除筛选，把 ' + games.length + ' 个游戏都看一遍。'}
          </p>
          <button
            type="button"
            data-testid="games-clear"
            onClick={clearFilters}
            className="mt-4 rounded-xl bg-[#3d1d5c] px-5 py-2.5 text-sm font-black text-amber-100 shadow transition hover:scale-[1.02]"
          >
            清除筛选
          </button>
        </div>
      )}
    </>
  );
}
