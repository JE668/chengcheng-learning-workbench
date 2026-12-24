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

/** 学科固定顺序：偏科提示要稳，不能随游戏表顺序变 */
const SUBJECT_ORDER = ['语文', '数学', '英语', '科学', '专注'];

/** titleOf：游戏 id → 中文名（由成长册传入，免得这个组件自己再拉一份 47 个游戏的元数据） */
export default function WeeklyFocus({
  titleOf,
  subjectOf,
  allGameIds = [],
  weakest = {},
}: {
  titleOf?: (id: string) => string | undefined;
  /** subjectOf：游戏 id → 学科（同样由成长册传入） */
  subjectOf?: (id: string) => string | undefined;
  allGameIds?: string[];
  /** weakest：学科 → 该科最该补的一关（成长册按薄弱分算好传进来） */
  weakest?: Record<string, { gameId: string; title: string }>;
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
  // 故事答题（story-capture）也会落错题流水，但它不是 /games 里的游戏，不参与覆盖计数
  const touchedGames =
    allGameIds.length > 0
      ? allGameIds.filter((id) => touched.has(id)).length
      : coverage.games.length;
  const titleFor = (id: string) =>
    (titleOf ? titleOf(id) : undefined) ?? (id === 'story-capture' ? '捕捉萌可' : id);
  const linkFor = (id: string, tag: string) =>
    id === 'story-capture'
      ? '/story/practice?tag=' + encodeURIComponent(tag)
      : canFocus(id)
        ? focusLink(id, tag)
        : '/games/' + id;

  // 按学科数一数：这周碰过几个、总共几个（偏科就看这一排）
  const subjectRows = SUBJECT_ORDER.map((name) => {
    const ids = allGameIds.filter((id) => subjectOf?.(id) === name);
    return { name, total: ids.length, touched: ids.filter((id) => touched.has(id)).length };
  }).filter((s) => s.total > 0);
  const skew = (() => {
    if (subjectRows.length < 2) return null;
    const sorted = [...subjectRows].sort((a, b) => a.touched - b.touched || b.total - a.total);
    const worst = sorted[0];
    const best = sorted[sorted.length - 1];
    if (best.touched === 0) return null;
    if (worst.touched === 0) {
      return { worst, text: worst.name + ' 这周一个都没碰，去玩一个 ' + worst.name + ' 的？' };
    }
    if (best.touched >= worst.touched * 2) {
      return {
        worst,
        text:
          best.name +
          ' 碰了 ' +
          best.touched +
          ' 个、' +
          worst.name +
          ' 只碰了 ' +
          worst.touched +
          ' 个 —— 有点偏，换一科试试。',
      };
    }
    return null;
  })();

  const skewTarget = skew ? weakest[skew.worst.name] : undefined;

  return (
    <div
      className="felt-card felt-peach felt-stitched mb-4 rounded-3xl p-4"
      data-testid="weekly-focus"
      data-count={rows.length}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-black text-[#5b4032]">📌 这周最该练的 3 类</p>
        <p className="text-[11px] font-bold text-[#6b5040]">按最近 7 天答错的题数排</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs font-bold text-[#6b5040]" data-testid="weekly-focus-empty">
          这周还没攒下错题记录。多玩几局，萌可就能告诉你该补哪一类了。
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li
              key={r.gameId + r.tag}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/70 px-3 py-2"
              data-testid={'weekly-focus-' + i}
              data-game={r.gameId}
              data-tag={r.tag}
              data-wrong={r.wrong}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-[#5b4032]">
                  <span className="mr-1">{MEDALS[i] ?? '·'}</span>
                  {titleFor(r.gameId)} · {r.tag}
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-[#6b5040]">
                  错了 {r.wrong} 次 · 摊在 {r.days} 局里
                </p>
              </div>
              <Link
                href={linkFor(r.gameId, r.tag)}
                data-testid={'weekly-focus-go-' + i}
                className="shrink-0 rounded-full bg-[#f2a66a] px-3 py-1.5 text-[11px] font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] transition hover:brightness-105"
              >
                练这一类 →
              </Link>
            </li>
          ))}
        </ul>
      )}
      {allGameIds.length > 0 ? (
        <div
          className="mt-3 border-t border-[#ecd6c1] pt-2.5"
          data-testid="weekly-focus-coverage"
          data-games={touchedGames}
          data-tags={coverage.tags.length}
          data-untouched={untouched.length}
        >
          <p className="text-[11px] font-bold text-[#6b5040]">
            这周摸过 <b className="text-[#5b4032]">{touchedGames}</b> 个游戏、
            <b className="text-[#5b4032]">{coverage.tags.length}</b> 类题型；还有
            <b className="text-[#5b4032]"> {untouched.length} </b>个游戏没碰过。
          </p>
          {subjectRows.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5" data-testid="weekly-focus-subjects">
              {subjectRows.map((s, i) => (
                <li
                  key={s.name}
                  data-testid={'weekly-focus-subject-' + i}
                  data-subject={s.name}
                  data-touched={s.touched}
                  data-total={s.total}
                  className={
                    'rounded-full px-2 py-0.5 text-[10px] font-black ' +
                    (s.touched === 0
                      ? 'bg-white/70 text-[#7b5a44] ring-1 ring-[#e6d5c3]'
                      : 'bg-[#d9f0e2] text-[#2f6b55] ring-1 ring-[#9ed1bb]')
                  }
                >
                  {s.name} {s.touched}/{s.total}
                </li>
              ))}
            </ul>
          ) : null}
          {skew ? (
            <Link
              href={skewTarget ? '/games/' + skewTarget.gameId : '/games'}
              className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-2xl bg-white/75 px-3 py-2 text-[11px] font-bold text-[#5b4032] ring-1 ring-[#ecd6c1] transition hover:bg-white"
              data-testid="weekly-focus-skew"
              data-subject={skew.worst.name}
              data-game={skewTarget ? skewTarget.gameId : ''}
            >
              <span>⚖️ {skew.text}</span>
              <span
                className="shrink-0 font-black text-[#a1612f]"
                data-testid="weekly-focus-skew-go"
              >
                {skewTarget ? '先补《' + skewTarget.title + '》 →' : '去挑一关 →'}
              </span>
            </Link>
          ) : null}
          {untouched.length > 0 ? (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {untouched.slice(0, 3).map((id, i) => (
                <li key={id}>
                  <Link
                    href={'/games/' + id}
                    data-testid={'weekly-focus-open-' + i}
                    className="inline-block rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-[#b0523a] ring-1 ring-[#f4c4b4] transition hover:bg-[#fff1e2]"
                  >
                    {titleFor(id)} →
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
