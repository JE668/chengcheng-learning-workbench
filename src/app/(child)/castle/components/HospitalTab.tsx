'use client';

import Image from 'next/image';
import { FeltCard } from '@/components/design-system';
import { MokoAvatar } from '@/components/MokoAvatar';
import type { StateView } from './types';

/**
 * 萌可医院 —— 魔法钥匙季里医生萌可和护士萌可照顾萌可的地方。
 * 住院的是心情不足 3 颗心的入驻萌可；捣蛋萌可用魔法喷雾治疗并捉回。
 */
export function HospitalTab({
  state,
  busy,
  onUseSpray,
  onGoShop,
}: {
  state: StateView;
  busy: boolean;
  onUseSpray: () => void;
  onGoShop: () => void;
}) {
  const doctor = state.gallery.find((g) => g.name === '医生萌可');
  const patients = state.residents.filter((r) => r.mood < 3);
  const spray = Number(state.inventory.spray || 0);
  const trouble = state.troublemakers;
  return (
    <div className="space-y-4" data-testid="castle-hospital">
      <FeltCard tone="mint" className="flex items-center gap-3">
        {doctor ? (
          <MokoAvatar img={doctor.img} emoji={doctor.emoji} name={doctor.name} size={64} />
        ) : (
          <span className="text-4xl" aria-hidden="true">
            🏥
          </span>
        )}
        <div className="min-w-0">
          <h2 className="section-title">🏥 萌可医院</h2>
          <p className="text-xs text-[#6b5040] mt-1">
            魔法钥匙季里，医生萌可和护士萌可在这里照顾不舒服的萌可。
          </p>
        </div>
      </FeltCard>

      <FeltCard>
        <h3 className="font-black text-[#5b4032] mb-2">🩺 需要照顾的萌可（{patients.length}）</h3>
        {patients.length === 0 ? (
          <p className="text-sm text-[#2f7b62] font-bold">今天萌可们都健健康康，心情满满！</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {patients.map((r) => (
              <div key={r.key} className="w-24 text-center">
                <MokoAvatar
                  img={r.img}
                  emoji={r.emoji}
                  name={r.name}
                  size={72}
                  className="mx-auto"
                />
                <div className="text-sm font-bold text-[#5b4032] mt-1">{r.name}</div>
                <div className="text-xs text-[#9a4034]">{'❤️'.repeat(r.mood)} 需要照顾</div>
              </div>
            ))}
          </div>
        )}
      </FeltCard>

      <FeltCard tone={trouble.length > 0 ? 'rose' : 'cream'}>
        <h3 className="font-black text-[#5b4032] mb-2">🧴 捣蛋萌可治疗站</h3>
        {trouble.length === 0 ? (
          <p className="text-sm text-[#6b5040]">没有捣蛋萌可来捣乱，医院里静悄悄的～</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-3 mb-3">
              {trouble.map((t) => (
                <div key={t.key} className="w-20 text-center">
                  {t.img ? (
                    <Image
                      src={t.img}
                      alt={t.name}
                      width={56}
                      height={56}
                      className="mx-auto rounded-full border-2 border-[#e8a08a]"
                    />
                  ) : (
                    <span className="text-3xl" aria-hidden="true">
                      😈
                    </span>
                  )}
                  <div className="text-xs font-bold text-[#5b4032] mt-1">{t.name}</div>
                </div>
              ))}
            </div>
            {spray > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={onUseSpray}
                className="rounded-2xl bg-[#8fcdb4] px-4 py-2 text-sm font-black text-[#1f4a3a] shadow-[0_3px_0_#6fb399] active:translate-y-0.5 active:shadow-none disabled:opacity-50"
              >
                🧴 用魔法喷雾治疗并捉回 ×{spray}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onGoShop}
                className="rounded-2xl bg-[#f2a66a] px-4 py-2 text-sm font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] active:translate-y-0.5 active:shadow-none disabled:opacity-50"
              >
                🛍️ 去魔法商店换魔法喷雾
              </button>
            )}
          </>
        )}
      </FeltCard>

      <p className="text-xs text-[#6b5040]">
        小提示：完成「今日一练」打卡，萌可们就会恢复精神；溜进来的捣蛋萌可，要交给乐美和魔法喷雾来治愈哦。
      </p>
    </div>
  );
}
