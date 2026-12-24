'use client';

import Link from 'next/link';
import FocusTrend from '@/components/games/FocusTrend';
import type { FocusRun } from '@/lib/game-focus-log';
import { useMemo } from 'react';
import { games } from '@/lib/moko';
import type { GameStat } from '@/lib/adventure-map';
import {
  groupBySubject,
  rankWeak,
  weaknessOf,
  WEAK_LABEL,
  type WeakBand,
  type WeakRow,
} from '@/lib/game-weakness';

// 薄弱画像：一张「学科 × 游戏」热力图 + 最该补的三关。
// 颜色只由 game-weakness 的 score 决定，文案由同一个函数给，避免「颜色说稳、文字说差」。

const BAND_STYLE: Record<WeakBand, string> = {
  strong: 'bg-[#8fcdb4] text-[#1f4a3a]',
  ok: 'bg-[#c9e8d5] text-[#2f5a44]',
  weak: 'bg-[#fde3a7] text-[#6e4600]',
  veryWeak: 'bg-[#f7c4bd] text-[#7a2f2a]',
  untried: 'bg-white/70 text-[#7b5a44] ring-1 ring-[#e6d5c3]',
};

const LEGEND: WeakBand[] = ['strong', 'ok', 'weak', 'veryWeak', 'untried'];

export default function WeaknessMap({
  stats,
  recent,
  weakTags = {},
  focusRuns = {},
  subject = 'all',
}: {
  stats: Record<string, GameStat>;
  recent: Record<string, number[]>;
  weakTags?: Record<string, string>;
  /** focusRuns：gameId → 该游戏常错题型的练习记录（有就画一条小折线） */
  focusRuns?: Record<string, FocusRun[]>;
  subject?: string;
}) {
  const rows = useMemo<WeakRow[]>(
    () =>
      games.map((g) => {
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
      }),
    [stats, recent, weakTags]
  );

  const shown = useMemo(
    () => (subject === 'all' ? rows : rows.filter((r) => r.subject === subject)),
    [rows, subject]
  );
  const groups = useMemo(() => groupBySubject(shown), [shown]);
  const top = useMemo(() => rankWeak(shown), [shown]);

  return (
    <section
      className="felt-card felt-cream felt-stitched mb-4 rounded-3xl p-4"
      data-testid="weakness-map"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-black text-[#5b4032]">🎯 哪里还差一点</h2>
        <div className="flex flex-wrap items-center gap-1.5" data-testid="weakness-legend">
          {LEGEND.map((b) => (
            <span
              key={b}
              className={'rounded-full px-2 py-0.5 text-[10px] font-black ' + BAND_STYLE[b]}
            >
              {WEAK_LABEL[b]}
            </span>
          ))}
        </div>
      </div>

      {top.length > 0 ? (
        <ol className="mt-3 space-y-1.5" data-testid="weakness-top">
          {top.map((r, i) => (
            <li key={r.gameId} data-testid={'weakness-top-' + i}>
              <Link
                href={'/games/' + r.gameId}
                className="flex items-start gap-2 rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-[#ecd6c1] transition hover:bg-white"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2a66a] text-[11px] font-black text-[#4a2c1c]">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-black text-[#5b4032]">{r.title}</span>
                  <span className="ml-2 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#6b5040]">
                    {r.subject}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-bold text-[#6b5040]">
                    {r.reason}
                  </span>
                  {r.weakTag ? (
                    <span
                      data-testid={'weakness-tag-' + i}
                      className="mt-1 inline-block rounded-full bg-[#fde8dd] px-2 py-0.5 text-[10px] font-black text-[#9a4a2a] ring-1 ring-[#f4c4b4]"
                    >
                      常错：{r.weakTag}
                    </span>
                  ) : null}
                </span>
              </Link>
              {focusRuns[r.gameId]?.length ? (
                <FocusTrend runs={focusRuns[r.gameId]} tag={r.weakTag} className="mt-1.5" />
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 rounded-2xl bg-white/70 px-3 py-4 text-center text-xs font-bold text-[#6b5040]">
          还没玩过这里的游戏，随便挑一个开局吧。
        </p>
      )}

      <div className="mt-3 space-y-2" data-testid="weakness-grid">
        {groups.map((group) => (
          <div key={group.subject} data-testid={'weakness-row-' + group.subject}>
            <p className="mb-1 text-[11px] font-black text-[#6b5040]">
              {group.subject} · {group.rows.length} 个游戏
            </p>
            <div className="flex flex-wrap gap-1.5">
              {group.rows.map((r) => (
                <Link
                  key={r.gameId}
                  href={'/games/' + r.gameId}
                  data-testid={'weakness-tile-' + r.gameId}
                  data-band={r.band}
                  data-score={r.score}
                  title={r.weakTag ? r.reason + ' 常错：' + r.weakTag : r.reason}
                  className={
                    'rounded-lg px-2 py-1 text-[11px] font-bold transition hover:scale-105 ' +
                    BAND_STYLE[r.band]
                  }
                >
                  {r.title}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
