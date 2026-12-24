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
    chip: 'bg-[#ffe0cc] text-[#8a4514]',
    bar: 'from-[#ffb27a] to-[#f97316]',
    ring: '',
  },
  数学: {
    chip: 'bg-[#d6ecfb] text-[#1f5a80]',
    bar: 'from-[#8ecbff] to-[#0ea5e9]',
    ring: '',
  },
  英语: {
    chip: 'bg-[#ebe0f7] text-[#5a3a86]',
    bar: 'from-[#c9a9ff] to-[#8b5cf6]',
    ring: '',
  },
  科学: {
    chip: 'bg-[#d9f0e2] text-[#2f6b55]',
    bar: 'from-[#8ce8b4] to-[#10b981]',
    ring: '',
  },
};
const FALLBACK_TONE = {
  chip: 'bg-[#f3e8dc] text-[#6b5040]',
  bar: 'from-[#d9c3ab] to-[#b99673]',
  ring: '',
};

function toneOf(subject: string) {
  return SUBJECT_TONE[subject] ?? FALLBACK_TONE;
}

const TREND_TEXT: Record<string, string> = {
  up: 'text-[#2f7a62]',
  down: 'text-[#b0523a]',
  flat: 'text-[#6b5040]',
  none: 'text-[#7b5a44]',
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
          <p className="text-sm font-bold text-[#6b5040]">
            每个游戏练了几次、最高多少分、最近五次有没有进步，都记在这里。
          </p>
        </div>
        <Link
          href="/games"
          className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-4 py-2 text-xs font-black text-[#4a2c1c] shadow-[0_4px_0_#b86a4a] transition hover:brightness-105"
        >
          ← 回游戏乐园
        </Link>
      </div>

      {!ready ? (
        <div
          className="felt-card felt-cream felt-stitched rounded-3xl p-8 text-center text-sm font-bold text-[#6b5040]"
          data-testid="growth-loading"
        >
          翻开成长册……
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3" data-testid="growth-summary">
            <div className="felt-card felt-cream felt-stitched rounded-2xl p-3 text-center">
              <p className="text-[11px] font-bold text-[#6b5040]">玩过的游戏</p>
              <p
                className="mt-0.5 text-xl font-black text-[#5b4032] tabular-nums"
                data-testid="growth-played"
              >
                {summary.played}
                <span className="text-xs font-bold text-[#7b5a44]">/{summary.total}</span>
              </p>
            </div>
            <div className="felt-card felt-cream felt-stitched rounded-2xl p-3 text-center">
              <p className="text-[11px] font-bold text-[#6b5040]">一共玩了几局</p>
              <p
                className="mt-0.5 text-xl font-black text-[#5b4032] tabular-nums"
                data-testid="growth-plays"
              >
                {summary.plays}
              </p>
            </div>
            <div className="felt-card felt-cream felt-stitched rounded-2xl p-3 text-center">
              <p className="text-[11px] font-bold text-[#6b5040]">平均最高分</p>
              <p
                className="mt-0.5 text-xl font-black text-[#5b4032] tabular-nums"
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
                    ? 'bg-[#f2a66a] text-[#4a2c1c] shadow-[0_3px_0_#c97c48]'
                    : 'bg-white/85 text-[#5b4032] shadow-sm ring-1 ring-[#ecd6c1] hover:bg-white')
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
                  ? 'bg-[#2f7a62] text-white shadow'
                  : 'bg-white/85 text-[#5b4032] shadow-sm ring-1 ring-[#ecd6c1] hover:bg-white')
              }
            >
              {onlyPlayed ? '✓ 只看玩过的' : '只看玩过的'}
            </button>
          </div>

          {shown.length === 0 ? (
            <div
              className="felt-card felt-cream felt-stitched rounded-3xl p-8 text-center text-sm font-bold text-[#6b5040]"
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
                    className={'felt-card felt-cream felt-stitched rounded-3xl p-3.5'}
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
                          <h3 className="truncate text-sm font-black text-[#5b4032]">{r.title}</h3>
                          <span
                            className={
                              'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ' +
                              tone.chip
                            }
                          >
                            {r.subject}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-[#6b5040] tabular-nums">
                          {r.plays > 0
                            ? '第 ' + r.level + ' 档 · 最高 ' + r.best + ' 分 · ' + r.plays + ' 局'
                            : '还没玩过，去试试？'}
                        </p>
                      </div>
                      <Link
                        href={'/games/' + r.id}
                        className="shrink-0 rounded-full bg-[#f2a66a] px-3 py-1.5 text-[11px] font-black text-[#4a2c1c] shadow-[0_2px_0_#c97c48] transition hover:brightness-105"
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
                                  : 'border border-dashed border-[#d9c3ab] bg-white/70')
                              }
                              style={{
                                height: has ? 6 + Math.round(((v as number) / peak) * 34) : 12,
                              }}
                            />
                            <span className="text-[9px] font-bold text-[#7b5a44] tabular-nums">
                              {has ? v : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <p
                      className={
                        'mt-1 text-[11px] font-black ' + (TREND_TEXT[r.trend] ?? 'text-[#7b5a44]')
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
