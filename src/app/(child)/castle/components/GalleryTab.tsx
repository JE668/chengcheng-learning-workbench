'use client';

import { useState } from 'react';
import { FeltCard } from '@/components/design-system';
import { MokoAvatar } from '@/components/MokoAvatar';
import { SeriesCompleteBanner } from '@/components/SeriesCompleteBanner';
import { MOKO_SEASONS, mokoSeasonMeta, mokoSeasonOf, type MokoSeasonKey } from '@/lib/moko-season';
import type { StateView } from './types';

/** 图鉴（按原版季数分组：S1 奇妙萌可 … S7 皇家舞台 + 特别篇） */
export function GalleryTab({ state }: { state: StateView }) {
  const [active, setActive] = useState<MokoSeasonKey | 'all'>('all');
  const bySeason = MOKO_SEASONS.map((season) => ({
    season,
    items: state.gallery.filter((g) => mokoSeasonOf(g.name) === season.key),
  }));
  const ownedTotal = state.gallery.filter((g) => g.owned).length;
  const visible = bySeason.filter(
    ({ season, items }) => items.length > 0 && (active === 'all' || active === season.key)
  );
  const activeMeta = active === 'all' ? null : mokoSeasonMeta(active);
  return (
    <div className="space-y-6" data-testid="castle-gallery">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">📖 萌可图鉴</h2>
        <span className="text-sm font-bold text-[#6b5040]">
          共 {state.gallery.length} 种　已收集 {ownedTotal}
        </span>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="按季数筛选">
        <button
          type="button"
          onClick={() => setActive('all')}
          data-testid="gallery-filter-all"
          aria-pressed={active === 'all'}
          className={`rounded-full px-3 py-1.5 text-xs font-black transition shadow-[0_2px_0_rgba(123,90,68,0.18)] ${
            active === 'all'
              ? 'bg-[#f2a66a] text-[#4a2c1c]'
              : 'bg-white/80 text-[#6b5040] ring-1 ring-[#ecd6c1]'
          }`}
        >
          🌟 全部 {state.gallery.length}
        </button>
        {bySeason
          .filter(({ items }) => items.length > 0)
          .map(({ season, items }) => (
            <button
              key={season.key}
              type="button"
              onClick={() => setActive(season.key)}
              data-testid={`gallery-filter-${season.key}`}
              aria-pressed={active === season.key}
              className={`rounded-full px-3 py-1.5 text-xs font-black transition shadow-[0_2px_0_rgba(123,90,68,0.18)] ${
                active === season.key
                  ? 'bg-[#f2a66a] text-[#4a2c1c]'
                  : 'bg-white/80 text-[#6b5040] ring-1 ring-[#ecd6c1]'
              }`}
            >
              {season.emoji} {season.label} {items.filter((g) => g.owned).length}/{items.length}
            </button>
          ))}
      </div>
      {activeMeta && (
        <p className="rounded-2xl bg-[#fffdf8] px-4 py-3 text-sm font-bold text-[#6b5040] ring-1 ring-[#f0dcc8] shadow-[0_3px_0_#ecd6c1]">
          {activeMeta.emoji} {activeMeta.label} · {activeMeta.desc}
        </p>
      )}
      {visible.map(({ season, items }) => {
        const ownedCount = items.filter((g) => g.owned).length;
        const complete = ownedCount === items.length;
        return (
          <section
            key={season.key}
            data-testid={`gallery-season-${season.key}`}
            aria-label={season.label}
          >
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="text-2xl">{season.emoji}</span>
              <h2 className="section-title">{season.label}</h2>
              <span className="text-xs text-[#6b5040] hidden sm:inline">{season.desc}</span>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-full ml-auto ${
                  complete ? 'bg-[#fde3a7] text-[#6e4600]' : 'bg-[#f3e8dc] text-[#6b5040]'
                }`}
              >
                {complete ? '👑 本季全齐' : `${ownedCount}/${items.length}`}
              </span>
            </div>

            {complete && (
              <div className="mb-3">
                <SeriesCompleteBanner
                  catKey={items[0]?.category}
                  label={season.label}
                  emoji={season.emoji}
                  members={items.map((g) => ({ img: g.img, emoji: g.emoji, name: g.name }))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {items.map((g) => (
                <FeltCard
                  key={g.key}
                  tone={season.tone}
                  className={`text-center ${g.owned ? '' : 'opacity-70'}`}
                >
                  <MokoAvatar
                    img={g.img}
                    emoji={g.emoji}
                    name={g.name}
                    size={80}
                    owned={g.owned}
                    className="mx-auto"
                  />
                  <div className="font-bold text-[#5b4032] text-sm mt-1">{g.name}</div>
                  <div className="text-xs text-[#6b5040]">
                    {g.owned ? '已收集 ✅' : '未解锁 🔒'}
                  </div>
                </FeltCard>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
