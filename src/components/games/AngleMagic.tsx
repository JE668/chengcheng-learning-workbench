'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

const TARGETS = [30, 45, 60, 90, 120, 135, 150];
const ROUNDS: Record<number, number> = { 1: 5, 2: 7, 3: 10 };
const TOL: Record<number, { great: number; good: number; ok: number }> = {
  1: { great: 5, good: 10, ok: 18 },
  2: { great: 4, good: 8, ok: 15 },
  3: { great: 3, good: 6, ok: 12 },
};
const BATTERY = 10;

type Round = { target: number };

/** 生成一局的全部靶角度（确定性）。 */
export function makeRounds(rng: ReturnType<typeof makeRng>, total: number): Round[] {
  const pool = rng.shuffle(TARGETS);
  return Array.from({ length: total }, (_, i) => ({ target: pool[i % pool.length] }));
}

// 角度魔法：拖动光线对准靶角度，发射流星箭。
// GA 化：确定性靶序（同 seed 复现）、电量=还能射几箭、精度奖励（越准分越高）、一局复盘。
// 每箭都立刻回显「+-diff 度 → 得分」，让「每个选择立即影响结果」看得见。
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
  // 首帧确定性（SSR 一致性）：固定种子排靶，挂载后换种子重排。
  const [rounds, setRounds] = useState<Round[]>(() => makeRounds(makeRng(baseSeed), total));
  const [idx, setIdx] = useState(0);
  const [angle, setAngle] = useState(90);
  const [last, setLast] = useState<{ diff: number; pts: number } | null>(null);
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'angle-magic', onFinish, maxBattery: BATTERY });
  const target = rounds[idx % rounds.length].target;

  useEffect(() => {
    rngRef.current = makeRng(seedFromUrl() ?? Date.now() >>> 0);
    setRounds(makeRounds(rngRef.current, total));
    setIdx(0);
    setAngle(90);
  }, [total]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function shoot() {
    if (done) return;
    const diff = Math.abs(angle - target);
    const ok = diff <= tol.ok;
    setLast({ diff, pts: ok ? 10 : 0 });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
    // 精度奖励：5° 内 +20，10° 内 +10（连击奖励仍由 judgeAnswer 给）
    if (diff <= tol.great) ga.bonus(20);
    else if (diff <= tol.good) ga.bonus(10);
    if (idx + 1 >= total) {
      finish();
    } else {
      setIdx(idx + 1);
      setAngle(90);
    }
  }

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={idx + 1 + '/' + total}
      />
      <div className="mb-4 font-bold text-violet-900">目标角度：{target}°</div>
      <div className="relative w-48 h-48 mx-auto mb-6">
        <div className="absolute inset-0 rounded-full border-4 border-moko-cyan"></div>
        <div
          className="absolute top-1/2 left-1/2 w-1/2 h-1 origin-left bg-moko-rose transition-transform duration-300"
          style={{ transform: `translateY(-50%) rotate(${angle}deg)` }}
        ></div>
        <div
          className="absolute top-1/2 left-1/2 w-1/2 h-1 origin-left bg-gray-300"
          style={{ transform: 'translateY(-50%) rotate(0deg)' }}
        ></div>
        <div className="absolute top-1/2 left-1/2 w-4 h-4 bg-moko-violet rounded-full -translate-x-1/2 -translate-y-1/2"></div>
      </div>
      <div className="text-4xl font-black text-sky-700 mb-2">{angle}°</div>
      <input
        type="range"
        min="0"
        max="180"
        value={angle}
        onChange={(e) => setAngle(Number(e.target.value))}
        className="w-full mb-4 accent-moko-rose"
        aria-label="调整角度"
      />
      <button
        onClick={shoot}
        className="px-10 py-3 bg-gradient-to-r from-moko-cyan to-moko-blue text-white text-xl font-extrabold rounded-full shadow hover:scale-105 transition"
      >
        发射流星箭 ✨
      </button>
      {last && (
        <p
          className={`mt-3 text-base font-bold ${last.pts > 0 ? 'text-green-600' : 'text-red-500'}`}
        >
          差 {last.diff}°{' '}
          {last.diff <= tol.great
            ? '· 神准！'
            : last.diff <= tol.good
              ? '· 很准！'
              : last.diff <= tol.ok
                ? '· 命中'
                : '· 再近一点'}
        </p>
      )}
    </div>
  );
}
