'use client';

import { FeltCard } from '@/components/design-system';
import { magicShop } from '@/lib/moko';
import type { StateView } from './types';

/** 魔法商店（阳光能量兑换） */
export function ShopTab({
  state,
  busy,
  onBuy,
}: {
  state: StateView;
  busy: boolean;
  onBuy: (itemKey: string) => void;
}) {
  return (
    <div className="space-y-3">
      <h2 className="section-title">🧪 魔法商店（阳光能量）</h2>
      {magicShop.map((s) => (
        <FeltCard key={s.key} className="flex items-center gap-3">
          <div className="text-4xl">{s.icon}</div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-[#5b4032]">{s.name}</div>
            <div className="text-xs text-[#6b5040]">{s.desc}</div>
            {s.key === 'shield' && !state.canBuyShield && (
              <div className="text-xs text-[#b0523a]">
                需连续打卡 3 天（当前 {state.streakDays} 天）
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onBuy(s.key)}
            disabled={busy}
            className="whitespace-nowrap rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-4 py-2 text-sm font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] disabled:opacity-50"
          >
            ☀️ {s.cost}
          </button>
        </FeltCard>
      ))}
    </div>
  );
}
