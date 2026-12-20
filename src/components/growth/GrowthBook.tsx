/**
 * 成长册（/growth）：把 45 个游戏的「档位 / 局数 / 最高分 / 最近五次成绩」摊在一页里。
 *
 * 数据来源有两条：本机 localStorage（断网也能看）与服务端 game_runs 台账（换设备不丢），
 * 合并逻辑在 lib/game-stats-client.ts，这里只负责渲染与筛选。
 *
 * SSR 首帧必须是确定的：本机数据只在浏览器里有，所以先用 loading 骨架，
 * 水合之后再从 effect 里补真实数字（与 GameBestBadge 同一个套路，避免 hydration mismatch）。
 */
'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { games, mokoChars } from '@/lib/moko';
import { getRecentResults } from '@/lib/ga-engine';
import {
  fetchServerProgress,
  loadMergedGameStats,
  readLocalGameStats,
} from '@/lib/game-stats-client';
import { loadWeakTags } from '@/lib/game-recap';
import { mergeRecentScores } from '@/lib/game-progress';
import type { GameStat } from '@/lib/adventure-map';
import WeaknessMap from '@/components/growth/WeaknessMap';
import { weakestBySubject, weaknessOf } from '@/lib/game-weakness';
import WeeklyFocus from '@/components/growth/WeeklyFocus';
import WeeklyReport from '@/components/growth/WeeklyReport';
import { recentFocusRuns, type FocusRun } from '@/lib/game-focus-log';
import {
  RECENT_LIMIT,
  buildGrowthRows,
  filterGrowthRows,
  summarizeGrowth,
  trendLabel,
} from '@/lib/growth';

const SUBJECT_TONE: Record<string, { chip: string; bar: string; ring: string }> = {
  语文: {
    chip: 'bg-[#ffe6d5] text-[#b45309]',
    bar: 'from-[#ffb27a] to-[#f97316]',
    ring: 'ring-[#ffd7bd]',
  },
  数学: {
    chip: 'bg-[#dff0ff] text-[#0369a1]',
    bar: 'from-[#8ecbff] to-[#0ea5e9]',
    ring: 'ring-[#c9e8ff]',
  },
  英语: {
    chip: 'bg-[#efe4ff] text-[#6d28d9]',
    bar: 'from-[#c9a9ff] to-[#8b5cf6]',
    ring: 'ring-[#e3d6ff]',
  },
  科学: {
    chip: 'bg-[#d9f7e6] text-[#047857]',
    bar: 'from-[#8ce8b4] to-[#10b981]',
    ring: 'ring-[#c6f2d9]',
  },
};
const FALLBACK_TONE = {
  chip: 'bg-gray-100 text-gray-600',
  bar: 'from-gray-300 to-gray-500',
  ring: 'ring-gray-200',
};

function toneOf(subject: string) {
  return SUBJECT_TONE[subject] ?? FALLBACK_TONE;
}

const TREND_TEXT: Record<string, string> = {
  up: 'text-emerald-600',
  down: 'text-rose-500',
  flat: 'text-gray-500',
  none: 'text-gray-400',
};

export default function GrowthBook() {
  const [ready, setReady] = useState(false);
  const [stats, setStats] = useState<Record<string, GameStat>>({});
  const [recent, setRecent] = useState<Record<string, number[]>>({});
  const [weakTags, setWeakTags] = useState<Record<string, string>>({});
  // 薄弱卡里给「常错这一类」画一条最近 5 次的小折线：gameId → 该类题型的练习记录
  const [focusRuns, setFocusRuns] = useState<Record<string, FocusRun[]>>({});
  const [subject, setSubject] = useState('all');
  const [onlyPlayed, setOnlyPlayed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      // 先给本机成绩，页面立刻有内容；再去台账补换设备丢掉的部分。
      await Promise.resolve();
      if (!alive) return;
      const localStats = readLocalGameStats();
      const localRecent: Record<string, number[]> = {};
      for (const g of games) localRecent[g.id] = getRecentResults(g.id);
      setStats(localStats);
      setRecent(localRecent);
      const tags = loadWeakTags(games.map((g) => g.id));
      setWeakTags(tags);
      const fr: Record<string, FocusRun[]> = {};
      for (const g of games) {
        const tag = tags[g.id];
        if (!tag) continue;
        const runs = recentFocusRuns(g.id, tag);
        if (runs.length > 0) fr[g.id] = runs;
      }
      setFocusRuns(fr);
      setReady(true);

      let serverStats: Record<string, GameStat> | null = null;
      let serverRecent: Record<string, number[]> | null = null;
      try {
        serverStats = await loadMergedGameStats();
        const payload = await fetchServerProgress();
        serverRecent = payload?.recent ?? null;
      } catch {
        // 断网/未登录都当「没有服务端数据」，本机成绩照样能看。
      }
      if (!alive) return;
      if (serverStats) setStats(serverStats);
      if (serverRecent) {
        const merged = serverRecent;
        setRecent((prev) => {
          const next: Record<string, number[]> = { ...prev };
          for (const g of games) {
            next[g.id] = mergeRecentScores(prev[g.id] ?? [], merged[g.id] ?? []);
          }
          return next;
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const meta = useMemo(
    () => games.map((g) => ({ id: g.id, title: g.title, mokoKey: g.mokoKey, subject: g.subject })),
    []
  );
  const rows = useMemo(() => buildGrowthRows(meta, stats, recent), [meta, stats, recent]);
  // 偏科提示要能一键去补：按薄弱分给每个学科挑出最该补的那一关
  const weakest = useMemo(() => {
    const all = games.map((g) => {
      const stat = stats[g.id];
      return weaknessOf({
        gameId: g.id,
        title: g.title,
        subject: g.subject,
        best: stat?.best ?? 0,
        plays: stat?.plays ?? 0,
        level: stat?.level ?? 1,
        recent: recent[g.id] ?? [],
        weakTag: weakTags[g.id],
      });
    });
    const bySubject = weakestBySubject(all);
    const out: Record<string, { gameId: string; title: string }> = {};
    for (const [subj, row] of Object.entries(bySubject)) {
      out[subj] = { gameId: row.gameId, title: row.title };
    }
    return out;
  }, [stats, recent, weakTags]);
  const summary = useMemo(() => summarizeGrowth(rows), [rows]);
  const shown = useMemo(
    () => filterGrowthRows(rows, subject, onlyPlayed),
    [rows, subject, onlyPlayed]
  );

  const chips = [
    { key: 'all', label: '全部', played: summary.played, total: summary.total },
    ...summary.subjects.map((s) => ({
      key: s.subject,
      label: s.subject,
      played: s.played,
      total: s.total,
    })),
  ];

  return (
    <div className="mx-auto max-w-5xl fade-up" data-testid="growth-book">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title mb-1">成长册 📒</h1>
          <p className="text-sm font-bold text-gray-600">
            每个游戏练了几次、最高多少分、最近五次有没有进步，都记在这里。
          </p>
        </div>
        <Link
          href="/games"
          className="rounded-full bg-[#3d1d5c] px-4 py-2 text-xs font-black text-amber-100 shadow transition hover:brightness-110"
        >
          ← 回游戏乐园
        </Link>
      </div>

      {!ready ? (
        <div
          className="rounded-3xl bg-white/80 p-8 text-center text-sm font-bold text-gray-500"
          data-testid="growth-loading"
        >
          翻开成长册……
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3" data-testid="growth-summary">
            <div className="rounded-2xl bg-white/90 p-3 text-center shadow-sm">
              <p className="text-[11px] font-bold text-gray-500">玩过的游戏</p>
              <p
                className="mt-0.5 text-xl font-black text-[#3d1d5c] tabular-nums"
                data-testid="growth-played"
              >
                {summary.played}
                <span className="text-xs font-bold text-gray-400">/{summary.total}</span>
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 p-3 text-center shadow-sm">
              <p className="text-[11px] font-bold text-gray-500">一共玩了几局</p>
              <p
                className="mt-0.5 text-xl font-black text-[#3d1d5c] tabular-nums"
                data-testid="growth-plays"
              >
                {summary.plays}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 p-3 text-center shadow-sm">
              <p className="text-[11px] font-bold text-gray-500">平均最高分</p>
              <p
                className="mt-0.5 text-xl font-black text-[#3d1d5c] tabular-nums"
                data-testid="growth-avg"
              >
                {summary.avgBest}
              </p>
            </div>
          </div>

          <WeeklyReport
            titleOf={(id) =>
              games.find((g) => g.id === id)?.title ?? (id === 'story-capture' ? '捕捉萌可' : id)
            }
            subjectOf={(id) => games.find((g) => g.id === id)?.subject}
          />

          <WeeklyFocus
            titleOf={(id) =>
              games.find((g) => g.id === id)?.title ?? (id === 'story-capture' ? '捕捉萌可' : id)
            }
            allGameIds={games.map((g) => g.id)}
            subjectOf={(id) => games.find((g) => g.id === id)?.subject}
            weakest={weakest}
          />

          <WeaknessMap
            stats={stats}
            recent={recent}
            weakTags={weakTags}
            focusRuns={focusRuns}
            subject={subject}
          />

          <div className="mb-4 flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setSubject(c.key)}
                data-testid={'growth-chip-' + c.key}
                data-active={subject === c.key ? '1' : '0'}
                className={
                  'rounded-full px-3 py-1.5 text-xs font-black transition ' +
                  (subject === c.key
                    ? 'bg-[#3d1d5c] text-amber-100 shadow'
                    : 'bg-white/85 text-[#3d1d5c] shadow-sm hover:bg-white')
                }
              >
                {c.label}
                <span className="ml-1 text-[10px] font-bold opacity-70 tabular-nums">
                  {c.played}/{c.total}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOnlyPlayed((v) => !v)}
              data-testid="growth-only-played"
              data-active={onlyPlayed ? '1' : '0'}
              className={
                'rounded-full px-3 py-1.5 text-xs font-black transition ' +
                (onlyPlayed
                  ? 'bg-emerald-500 text-white shadow'
                  : 'bg-white/85 text-[#3d1d5c] shadow-sm hover:bg-white')
              }
            >
              {onlyPlayed ? '✓ 只看玩过的' : '只看玩过的'}
            </button>
          </div>

          {shown.length === 0 ? (
            <div
              className="rounded-3xl bg-white/85 p-8 text-center text-sm font-bold text-gray-500"
              data-testid="growth-empty"
            >
              这个筛选下还没有成绩，去玩一局就有啦～
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {shown.map((r) => {
                const tone = toneOf(r.subject);
                const peak = Math.max(1, ...r.recent);
                return (
                  <li
                    key={r.id}
                    data-testid="growth-row"
                    data-game-id={r.id}
                    data-trend={r.trend}
                    className={'rounded-3xl bg-white/90 p-3.5 shadow-sm ring-2 ' + tone.ring}
                  >
                    <div className="flex items-center gap-3">
                      <Image
                        src={mokoChars[r.mokoKey]?.img || '/moko/hopeping.webp'}
                        alt={r.title}
                        width={56}
                        height={56}
                        className="h-12 w-12 shrink-0 rounded-full border-2 border-white bg-white object-cover shadow"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-sm font-black text-[#3d1d5c]">{r.title}</h3>
                          <span
                            className={
                              'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ' +
                              tone.chip
                            }
                          >
                            {r.subject}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-gray-500 tabular-nums">
                          {r.plays > 0
                            ? '第 ' + r.level + ' 档 · 最高 ' + r.best + ' 分 · ' + r.plays + ' 局'
                            : '还没玩过，去试试？'}
                        </p>
                      </div>
                      <Link
                        href={'/games/' + r.id}
                        className="shrink-0 rounded-full bg-[#3d1d5c]/90 px-3 py-1.5 text-[11px] font-black text-amber-100 transition hover:brightness-110"
                      >
                        {r.plays > 0 ? '再玩' : '去玩'}
                      </Link>
                    </div>

                    <div className="mt-2.5 flex items-end gap-1.5" data-testid="growth-spark">
                      {Array.from({ length: RECENT_LIMIT }).map((_, i) => {
                        const v = r.recent[i];
                        const has = typeof v === 'number';
                        return (
                          <div key={i} className="flex flex-1 flex-col items-center gap-0.5">
                            <div
                              data-filled={has ? '1' : '0'}
                              className={
                                'w-full rounded-md ' +
                                (has
                                  ? 'bg-gradient-to-t ' + tone.bar
                                  : 'border border-dashed border-gray-300 bg-gray-50')
                              }
                              style={{
                                height: has ? 6 + Math.round(((v as number) / peak) * 34) : 12,
                              }}
                            />
                            <span className="text-[9px] font-bold text-gray-400 tabular-nums">
                              {has ? v : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <p
                      className={
                        'mt-1 text-[11px] font-black ' + (TREND_TEXT[r.trend] ?? 'text-gray-400')
                      }
                      data-testid="growth-trend"
                    >
                      {trendLabel(r)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
