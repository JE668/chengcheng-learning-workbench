'use client';

import Image from 'next/image';
import { FeltCard } from '@/components/design-system';
import { MokoAvatar } from '@/components/MokoAvatar';
import { EmptyState } from '@/components/EmptyState';
import { determineFrame, determineBadge, STAGE_LABEL, type StateView } from './types';
import { castleSkinTheme } from '@/components/castle/castle-skins';
import { HallLineup, hallLineupSlots } from './HallLineup';

/** 大厅：入驻萌可 + 捣蛋萌可捣乱动画 + 皮肤背景 */
export function HallTab({ state }: { state: StateView }) {
  const theme = castleSkinTheme(state.skin);
  // 固定站位里的乐美与六位皇室萌可已经站在舞台上了，居民列表不再重复展示一遍
  const lineupNames = new Set(hallLineupSlots().map((s) => s.name));
  const otherResidents = state.residents.filter((r) => !lineupNames.has(r.name));
  return (
    <FeltCard
      tone="sand"
      className={`relative overflow-hidden p-0 ${state.shieldEquipped > 0 ? 'shield-glow' : ''}`}
    >
      <div
        data-testid="castle-hall"
        data-skin={theme.key}
        className="castle-bg rounded-2xl p-4 min-h-[260px]"
        style={{ backgroundImage: theme.hallImage, backgroundSize: theme.hallSize }}
      >
        <span
          data-testid="castle-hall-skin"
          className="pointer-events-none absolute right-3 top-3 z-20 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-black text-[#7a4a2a] shadow-[0_2px_0_rgba(123,90,68,0.18)]"
        >
          {theme.emoji} {theme.name}
        </span>
        {state.troublemakers.length > 0 && (
          <div className="absolute inset-0 pointer-events-none">
            {state.troublemakers.map((t, i) => (
              <Image
                key={i}
                src={t.img || '/moko/lemei.webp'}
                alt={t.name}
                width={64}
                height={64}
                className="trouble-fly absolute w-16 h-16 rounded-full border-2 border-[#e8a08a] shadow-lg"
                style={{
                  // 取模：捣乱萌可再多也只能在卡内游走，否则绝对定位会把卡片 scrollWidth 撑到几千 px
                  top: `${10 + (i % 4) * 18}%`,
                  left: `${20 + (i % 3) * 25}%`,
                  animationDelay: `${i * 0.4}s`,
                }}
              />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-4 relative z-10">
          <div className="w-full">
            <HallLineup state={state} />
          </div>
          {otherResidents.map((r) => (
            <div
              key={r.key}
              className={`w-28 text-center ${r.mood < 3 ? 'moko-sad' : 'moko-enter'} ${r.stage === 'friend' ? 'moko-walk' : ''}`}
            >
              <div className="relative">
                <MokoAvatar
                  img={r.img}
                  emoji={r.emoji}
                  name={r.name}
                  size={96}
                  eager
                  className="mx-auto"
                  frameKey={determineFrame(state.inventory)}
                  badgeKey={determineBadge(state.inventory)}
                />
                <div className="absolute -top-2 -right-2 text-lg">
                  {'❤️'.repeat(r.mood)}
                  {'🖤'.repeat(3 - r.mood)}
                </div>
              </div>
              <div className="font-bold text-[#5b4032] text-sm mt-1">{r.name}</div>
              <div className="text-xs text-[#6b5040]">{STAGE_LABEL[r.stage]}</div>
              {r.stage !== 'friend' && (
                <div className="h-1.5 rounded-full bg-[#f0e2d3] mt-1 overflow-hidden">
                  <div
                    className="h-full bg-[#7fbf9e] transition-all duration-700"
                    style={{ width: `${Math.round(r.progress * 100)}%` }}
                  />
                </div>
              )}
              {r.stage === 'friend' && (
                <div className="text-xs text-[#2f7b62] font-bold mt-1">产出 ⭐</div>
              )}
            </div>
          ))}
          {state.residents.length === 0 && (
            <EmptyState
              emoji="🧸"
              title="还没有萌可入驻"
              desc="去完成「今日一练」打卡，就能召唤第一只萌可啦！"
            />
          )}
        </div>
      </div>
      {state.troublemakers.length > 0 && (
        <p className="text-[#9a4034] font-bold text-sm mt-3">
          ⚠️ {state.troublemakers.length}{' '}
          只捣蛋萌可溜进城堡捣乱！快在背包用魔法喷雾，和乐美一起把它们捉回去，或请爸爸妈妈补作业。
        </p>
      )}
    </FeltCard>
  );
}
