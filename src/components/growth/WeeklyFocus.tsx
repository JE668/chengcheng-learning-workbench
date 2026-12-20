// 📌 成长册顶部：这周最该练的 3 类题型，每行带一枚「练这一类」直达。
//
// 数据来自 `cc:gaTagMiss:v1`（每局结算时落的错题流水，见 game-tags-log.ts）。
// localStorage 只能在挂载后读：放进 useMemo 会让 SSR 首帧和客户端不一致。

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { canFocus, focusLink } from '@/lib/game-focus';
import { weeklyCoverage, weeklyTopTags, type WeeklyTag } from '@/lib/game-tags-log';
import { useMountEffect } from '@/lib/use-mount-effect';

const MEDALS = ['🥇', '🥈', '🥉'];

/** titleOf：游戏 id → 中文名（由成长册传入，免得这个组件自己再拉一份 47 个游戏的元数据） */
export default function WeeklyFocus({
  titleOf,
  allGameIds = [],
}: {
  titleOf?: (id: string) => string;
  allGameIds?: string[];
}) {
  const [rows, setRows] = useState<WeeklyTag[]>([]);
  const [coverage, setCoverage] = useState<{ games: string[]; tags: string[] }>({
    games: [],
    tags: [],
  });
  const [ready, setReady] = useState(false);

  useMountEffect(() => {
    setRows(weeklyTopTags());
    setCoverage(weeklyCoverage());
    setReady(true);
  });

  if (!ready) return null;

  const touched = new Set(coverage.games);
  const untouched = allGameIds.filter((id) => !touched.has(id));

  return (
    <div
      className="mb-4 rounded-3xl bg-white/90 p-4 shadow-sm"
      data-testid="weekly-focus"
      data-count={rows.length}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-black text-[#3d1d5c]">📌 这周最该练的 3 类</p>
        <p className="text-[11px] font-bold text-gray-500">按最近 7 天答错的题数排</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs font-bold text-gray-500" data-testid="weekly-focus-empty">
          这周还没攒下错题记录。多玩几局，萌可就能告诉你该补哪一类了。
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li
              key={r.gameId + r.tag}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-50 px-3 py-2"
              data-testid={'weekly-focus-' + i}
              data-game={r.gameId}
              data-tag={r.tag}
              data-wrong={r.wrong}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-[#3d1d5c]">
                  <span className="mr-1">{MEDALS[i] ?? '·'}</span>
                  {titleOf ? titleOf(r.gameId) : r.gameId} · {r.tag}
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-gray-500">
                  错了 {r.wrong} 次 · 摊在 {r.days} 局里
                </p>
              </div>
              <Link
                href={canFocus(r.gameId) ? focusLink(r.gameId, r.tag) : '/games/' + r.gameId}
                data-testid={'weekly-focus-go-' + i}
                className="shrink-0 rounded-full bg-rose-500 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110"
              >
                练这一类 →
              </Link>
            </li>
          ))}
        </ul>
      )}
      {allGameIds.length > 0 ? (
        <div
          className="mt-3 border-t border-rose-100 pt-2.5"
          data-testid="weekly-focus-coverage"
          data-games={coverage.games.length}
          data-tags={coverage.tags.length}
          data-untouched={untouched.length}
        >
          <p className="text-[11px] font-bold text-gray-500">
            这周摸过 <b className="text-[#3d1d5c]">{coverage.games.length}</b> 个游戏、
            <b className="text-[#3d1d5c]">{coverage.tags.length}</b> 类题型；还有
            <b className="text-[#3d1d5c]"> {untouched.length} </b>个游戏没碰过。
          </p>
          {untouched.length > 0 ? (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {untouched.slice(0, 3).map((id, i) => (
                <li key={id}>
                  <Link
                    href={'/games/' + id}
                    data-testid={'weekly-focus-open-' + i}
                    className="inline-block rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-rose-500 ring-1 ring-rose-200 transition hover:bg-rose-50"
                  >
                    {titleOf ? titleOf(id) : id} →
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
