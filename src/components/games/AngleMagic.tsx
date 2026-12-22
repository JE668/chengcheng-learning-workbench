'use client';

import { useCallback, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { Protractor } from '@/components/machines/Protractor';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { ROUNDS, TOL, BATTERY, Round, makeRounds, angleTag } from '@/lib/game-rules/angle-magic';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

type Shot = { diff: number; pts: number; ok: boolean };

// 角度魔法：拖动量角器指针（或 ±1 / ±10 微调）对准靶角度，发射流星箭。
// GA 化：确定性靶序（同 seed 复现）、电量=还能射几箭、精度奖励（越准分越高）、一局复盘。
// 每箭都立刻回显「差几度 → 什么评价 → +几分」，让「每个选择立即影响结果」看得见。
export default function AngleMagic({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const total = ROUNDS[lv];
  const tol = TOL[lv];
  const baseSeed = lv * 8819 + 23;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子排靶，挂载后换 URL 种子 / 时间种子重排。
  const [rounds, setRounds] = useState<Round[]>(() => makeRounds(makeRng(baseSeed), total));
  const [idx, setIdx] = useState(0);
  const [angle, setAngle] = useState(90);
  const [last, setLast] = useState<Shot | null>(null);
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'angle-magic', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;
  const target = rounds[idx % rounds.length].target;

  const resetForLevel = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('angle-magic') ?? Date.now() >>> 0);
    setRounds(makeRounds(rngRef.current, total));
    setIdx(0);
    setAngle(90);
    setLast(null);
  }, [total]);

  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [total]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function shoot() {
    if (done) return;
    recordGameAction(angle);
    const diff = Math.abs(angle - target);
    const ok = diff <= tol.ok;
    const delta = ga.answer(ok, angleTag({ target }));
    // 精度奖励：5° 内 +20，10° 内 +10（连击奖励已含在 delta 里）。与服务端重放同口径。
    let bonus = 0;
    if (diff <= tol.great) bonus = 20;
    else if (diff <= tol.good) bonus = 10;
    if (bonus > 0) ga.bonus(bonus);
    setLast({ diff, pts: delta + bonus, ok });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (idx + 1 >= total) {
      finish();
    } else {
      setIdx(idx + 1);
      setAngle(90);
    }
  }

  const rank = !last
    ? ''
    : last.diff <= tol.great
      ? '神准！'
      : last.diff <= tol.good
        ? '很准！'
        : last.diff <= tol.ok
          ? '命中'
          : '再近一点';

  return (
    <GameStage testId="angle-magic" className="p-4 text-center sm:p-6">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={idx + 1 + '/' + total}
      />
      <div className="mb-2 flex items-center justify-center gap-2 text-xs font-bold">
        <span
          data-testid="angle-round"
          data-count={idx}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + (idx + 1) + ' / ' + total + ' 箭'}
        </span>
      </div>
      <div data-testid="angle-target" className="mb-3 text-lg font-bold text-amber-100">
        目标角度：{target}°
      </div>
      <Protractor angle={angle} onChange={setAngle} disabled={done} />
      <button
        type="button"
        data-testid="angle-shoot"
        onClick={shoot}
        disabled={done}
        className="mt-4 rounded-full bg-gradient-to-r from-moko-cyan to-moko-blue px-10 py-3 text-xl font-extrabold text-white shadow transition hover:scale-105 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
      >
        发射流星箭 ✨
      </button>
      <div className="mt-3 flex h-7 items-center justify-center" aria-live="polite">
        {last && (
          <p
            data-testid="angle-feedback"
            data-ok={last.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-base font-bold ' +
              (last.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {last.ok ? '🎯 ' : '💨 '}
            {'差 ' + last.diff + '° · ' + rank}
            {last.pts > 0 && (
              <span
                data-testid="angle-pop"
                className="animate-[celebratePop_0.45s_ease-out] rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-amber-950"
              >
                {'+' + last.pts}
              </span>
            )}
          </p>
        )}
      </div>
    </GameStage>
  );
}
