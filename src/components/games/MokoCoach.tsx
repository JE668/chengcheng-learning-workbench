'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { mokoChars } from '@/lib/moko';
import { bondStatus, getMokoBond, mokoCheer, type MokoMood } from '@/lib/moko-bond';
import {
  emitGaPulse,
  MOKO_BLESS_BATTERY,
  MOKO_CHARGE_MAX,
  subscribeGaPulse,
  type GaPulse,
} from '@/lib/ga-pulse';
import { loadMergedBondXp } from '@/lib/game-stats-client';
import { useMountEffect } from '@/lib/use-mount-effect';

/**
 * 🧸 萌可教练 —— 每一局都有镇守萌可站在你身边，实时给反应。
 *
 * 之前萌可只出现在游戏外壳的标题屏和结算页：玩的时候它不在，答题就是答题。
 * 现在 useGaRun 每次作答会发一条 pulse，这里统一消费：
 *   · 答对 → 萌可跳起来夸你；答错 → 摇摇头鼓励你（不重复 TTS，纯文字气泡）；
 *   · 连对 3 题 → 连击台词；电量 ≤2 → 提醒你稳住；
 *   · 每答对 1 题攒 1 格「萌可能量」，攒满 3 格出现「✨ 祝福 +2⚡」按钮；
 *     点一下消耗能量给当前游戏回复电量 —— 把「和萌可的关系」变成玩法本身。
 *   · 气泡旁显示和这只萌可的「默契等级」（localStorage，跨游戏累计）。
 *
 * 首帧只渲染萌可的自我介绍（确定性），默契值在挂载后再从 localStorage 读取。
 */
export default function MokoCoach({ gameId, mokoKey }: { gameId: string; mokoKey: string }) {
  const moko = mokoChars[mokoKey] || mokoChars.lemei;
  const [xp, setXp] = useState(0);
  const [charge, setCharge] = useState(0);
  const chargeRef = useRef(0);
  const seqRef = useRef(0);
  const [reaction, setReaction] = useState<{ mood: MokoMood; line: string; key: number } | null>(
    null
  );

  // 首帧不读 localStorage（否则 SSR 与客户端首帧不一致），挂载后再补上默契值。
  useMountEffect(() => {
    setXp(getMokoBond(mokoKey).xp);
    // 换设备 / 清缓存后默契值从台账补回来（只增不减，读不到就沿用本机）。
    void loadMergedBondXp(mokoKey)
      .then((v) => {
        if (v > 0) setXp(v);
      })
      .catch(() => {});
  });

  useEffect(() => {
    function onPulse(pulse: GaPulse) {
      if (pulse.gameId !== gameId) return;
      if (pulse.type === 'answer') {
        if (typeof pulse.charge === 'number') {
          chargeRef.current = pulse.charge;
          setCharge(pulse.charge);
        }
        seqRef.current += 1;
        const seed = seqRef.current + pulse.streak;
        let mood: MokoMood = pulse.ok ? 'correct' : 'wrong';
        if (pulse.ok && pulse.streak >= 3) mood = 'combo';
        else if (pulse.ok && typeof pulse.battery === 'number' && pulse.battery <= 2) mood = 'low';
        const line =
          pulse.ok && chargeRef.current >= MOKO_CHARGE_MAX
            ? (pulse.streak >= 3 ? '连对 ' + pulse.streak + ' 题！' : '') +
              '能量满格，点「萌可祝福」给' +
              moko.name +
              '回电 ⚡'
            : mokoCheer(mood, moko.name, seed, pulse.streak);
        setReaction({ mood, line, key: seqRef.current });
        return;
      }
      if (pulse.type === 'blessed') {
        chargeRef.current = 0;
        setCharge(0);
        seqRef.current += 1;
        setReaction({
          mood: 'bless',
          line: mokoCheer('bless', moko.name, seqRef.current),
          key: seqRef.current,
        });
      }
    }
    return subscribeGaPulse(onPulse);
  }, [gameId, moko.name]);

  const status = bondStatus(xp);
  const line = reaction?.line || moko.line;
  const anim = reaction
    ? reaction.mood === 'wrong'
      ? 'animate-[mokoShake_0.4s_ease-in-out]'
      : 'animate-[mokoBounce_0.5s_ease-in-out]'
    : '';

  return (
    <div
      data-testid="moko-coach"
      className="relative mx-1 mt-1 flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-violet-100 via-pink-50 to-amber-50 px-3 py-2 ring-1 ring-violet-200"
    >
      <div key={reaction?.key ?? 'idle'} className={'shrink-0 ' + anim}>
        {moko.img ? (
          <Image
            src={moko.img}
            alt={moko.name}
            width={44}
            height={44}
            loading="eager"
            className="h-11 w-11 rounded-full border-2 border-white object-cover shadow"
          />
        ) : (
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-2xl shadow">
            {moko.emoji}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-black text-violet-800">{moko.name}</span>
          <span
            data-testid="moko-bond"
            className="rounded-full bg-white px-2 py-px text-[10px] font-black text-violet-800"
            title={'默契值 ' + status.xp + (status.maxed ? ' · 已满级' : ' / ' + status.nextAt)}
          >
            {'默契 Lv.' + status.level + ' · ' + status.title}
          </span>
        </div>
        <p
          data-testid="moko-coach-line"
          aria-live="polite"
          className="line-clamp-2 text-[13px] font-bold leading-snug text-violet-950"
        >
          {line}
        </p>
        <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-gradient-to-r from-pink-400 to-violet-500 transition-all"
            style={{ width: status.pct + '%' }}
          />
        </div>
      </div>
      {charge >= MOKO_CHARGE_MAX && (
        <button
          type="button"
          data-testid="moko-bless"
          onClick={() => emitGaPulse({ type: 'bless', gameId })}
          className="shrink-0 rounded-2xl bg-amber-300 px-3 py-2 text-xs font-black text-[#3b1f63] shadow-[0_4px_0_#b45309] transition active:translate-y-0.5 active:shadow-[0_1px_0_#b45309]"
        >
          {'✨ 祝福 +' + MOKO_BLESS_BATTERY + '⚡'}
        </button>
      )}
    </div>
  );
}
