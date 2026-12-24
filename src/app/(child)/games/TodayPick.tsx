'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMountEffect } from '@/lib/use-mount-effect';
import { weeklyTopTags, type WeeklyTag } from '@/lib/game-tags-log';
import { tagPracticeHref, titleForGame, type CatalogGame } from '@/lib/game-catalog';

/**
 * 乐园首页的「今天先练这个」：取这周错题流水里错得最多的一类，一按直达练习局。
 * 首帧没有数据 → 不渲染；挂载后才读本地错题流水（SSR 与水合首帧一致）。
 */
export default function TodayPick({ games }: { games: CatalogGame[] }) {
  const [pick, setPick] = useState<WeeklyTag | null>(null);

  useMountEffect(() => {
    const top = weeklyTopTags(Date.now(), 1);
    setPick(top.length > 0 ? top[0] : null);
  });

  if (!pick) return null;
  const target = tagPracticeHref(pick.gameId, pick.tag);
  const title = titleForGame(games, pick.gameId);
  return (
    <section
      data-testid="today-pick"
      data-game={pick.gameId}
      data-tag={pick.tag}
      className="felt-card felt-mint felt-stitched mb-5 flex items-center justify-between gap-3 rounded-[1.6rem] p-3.5"
    >
      <div className="min-w-0">
        <p className="text-[11px] font-black tracking-wide text-[#b0523a]">🎯 今天先练这个</p>
        <p className="mt-0.5 truncate text-sm font-black text-[#5b4032]">
          {title} · {pick.tag}
        </p>
        <p className="mt-0.5 text-[11px] font-bold text-[#6b5040]">
          {'这周错了 ' + pick.wrong + ' 次，先把这一类练熟'}
        </p>
      </div>
      <Link
        href={target.href}
        data-testid="today-pick-go"
        className="shrink-0 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-3.5 py-2 text-xs font-black text-[#4a2c1c] shadow-[0_4px_0_#b86a4a] transition hover:scale-[1.03]"
      >
        {target.focused ? '去练这一类 →' : '去玩 →'}
      </Link>
    </section>
  );
}
