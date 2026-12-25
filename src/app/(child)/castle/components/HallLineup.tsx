'use client';

import { useState } from 'react';
import { MokoAvatar } from '@/components/MokoAvatar';
import { HALL_LINEUP_SLOTS } from './hall-lineup-data';
import type { StateView } from '@/app/(child)/castle/components/types';

/** 大厅固定站位的「乐美 + 六位皇室萌可」：点击任意一只，它会说出自己的台词。 */
export interface LineupSlot {
  key: string;
  name: string;
  img: string;
  emoji: string;
  line: string;
  item?: string;
  /** 站位（相对舞台的百分比，左上角为原点；组件内部再做 translate 居中） */
  x: number;
  y: number;
  size: number;
  host?: boolean;
}

export function hallLineupSlots(): LineupSlot[] {
  // 每次返回浅拷贝，避免调用方（如 HallTab 的 name 集合）误改共享常量
  return HALL_LINEUP_SLOTS.map((s) => ({ ...s }));
}

export function HallLineup({ state }: { state: StateView }) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const slots = hallLineupSlots();
  const ownedNames = new Set(state.gallery.filter((g) => g.owned).map((g) => g.name));
  const isOwned = (s: LineupSlot) => s.host || ownedNames.has(s.name);
  const active = slots.find((s) => s.key === activeKey) ?? null;
  const bubble = active
    ? isOwned(active)
      ? active.line
      : `我还没来到你的城堡哦～完成今日一练，说不定就能遇见我啦！`
    : null;

  return (
    <div data-testid="hall-lineup" className="relative z-10 mb-4">
      <div
        data-testid="hall-lineup-stage"
        role="group"
        aria-label="乐美和六位皇室萌可"
        className="relative mx-auto h-[300px] w-full max-w-[430px] sm:h-[320px]"
      >
        {slots.map((s) => {
          const owned = isOwned(s);
          const selected = activeKey === s.key;
          return (
            <button
              key={s.key}
              type="button"
              data-testid={`lineup-${s.key}`}
              aria-label={s.name}
              aria-pressed={selected}
              onClick={() => setActiveKey((k) => (k === s.key ? null : s.key))}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl px-1 py-1 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2a66a] ${
                selected ? 'scale-110' : 'hover:scale-105'
              }`}
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
            >
              <span
                className={`relative block rounded-full transition-shadow ${
                  selected
                    ? 'ring-4 ring-[#f2a66a] ring-offset-2 ring-offset-white/60 shadow-[0_0_0_6px_rgba(242,166,106,0.25)]'
                    : 'ring-2 ring-white/70'
                } ${s.host ? 'animate-[mokoBounce_2.4s_ease-in-out_infinite]' : ''}`}
              >
                <MokoAvatar
                  img={s.img}
                  emoji={s.emoji}
                  name={s.name}
                  size={s.size}
                  owned={owned}
                  eager
                />
                {s.host && (
                  <span
                    className="pointer-events-none absolute -right-1.5 -top-2 text-base"
                    aria-hidden
                  >
                    👑
                  </span>
                )}
              </span>
              <span className="mt-0.5 max-w-[68px] truncate rounded-full bg-white/80 px-1.5 py-0.5 text-[11px] font-black text-[#5b4032] shadow-[0_1px_0_rgba(123,90,68,0.18)]">
                {s.name.replace('萌可', '')}
              </span>
            </button>
          );
        })}
      </div>

      {active && bubble ? (
        <div
          data-testid="hall-lineup-bubble"
          role="status"
          aria-live="polite"
          className="relative mx-auto -mt-1 max-w-[430px] rounded-2xl border-2 border-[#f3d9c2] bg-white/95 px-4 py-2.5 text-sm font-bold text-[#5b4032] shadow-[0_3px_0_#ecd6c1]"
        >
          <span
            className="absolute -top-2 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l-2 border-t-2 border-[#f3d9c2] bg-white"
            aria-hidden
          />
          <span className="relative">
            {active.emoji} <b>{active.name}</b>：{bubble}
            {isOwned(active) && active.item ? (
              <span className="ml-2 inline-block rounded-full bg-[#fff3e2] px-2 py-0.5 text-[11px] font-black text-[#9a5b1e]">
                魔法道具 · {active.item}
              </span>
            ) : null}
          </span>
        </div>
      ) : (
        <p className="mx-auto -mt-1 max-w-[430px] text-center text-xs font-bold text-[#6b5040]/90">
          ✨ 点一点点站在大厅里的萌可，听听它们想对你说什么～
        </p>
      )}
    </div>
  );
}
