'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { DialMachine } from '@/components/machines/DialMachine';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, Q, makeProblem, LEVEL_TIME, BATTERY, kindTag } from '@/lib/game-rules/make-ten';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

function TenFrame({ filled }: { filled: number }) {
  const cells = Array.from({ length: 10 }, (_, i) => i < filled);
  return (
    <div className="inline-grid grid-cols-5 gap-1.5 bg-white/10 rounded-2xl p-3">
      {cells.map((on, i) => (
        <div
          key={i}
          className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center text-lg transition-all duration-300 ${
            on
              ? 'bg-sky-700 text-white scale-100'
              : 'border-2 border-dashed border-white/30 text-white/60'
          }`}
        >
          {on ? '●' : ''}
        </div>
      ))}
    </div>
  );
}

// 十格阵魔法屋：凑十法（L1）/ 破十法（L2）/ 进位加法（L3）/ 退位减法（L4）/ 混合（L5）。
// GA 化升级：确定性种子（?seed= 可复跑）、魔法电池（每答耗电、答对回电、连击更省）、
// 一局留痕复盘（结算写「答对 x/y · 平均用时 · 最长连击」+ 最近五次成绩）。
export default function MakeTen({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(5, Math.max(1, level));
  const baseSeed = lv * 7919 + 1;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧必须确定性（SSR 一致性）：先用固定种子出题，挂载后再换成 URL 种子/时间种子。
  const [q, setQ] = useState<Q>(() => makeProblem(makeRng(baseSeed), lv));
  const [done, setDone] = useState(false);
  // 每答一题换一次 key，把拨号盘拨回中间位置（机关复位）。
  const [round, setRound] = useState(0);
  const ga = useGaRun({ gameId: 'make-ten', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('make-ten') ?? Date.now() >>> 0);
    setQ(makeProblem(rngRef.current, lv));
    setRound(0);
  }, [lv]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  const { time } = useCountdown(LEVEL_TIME[lv - 1], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function pick(n: number) {
    if (done) return;
    recordGameAction(n);
    const ok = n === q.answer;
    // 🚀 即时反馈：SFX (<50ms) + 触觉。try 包裹：jsdom 无 AudioContext 时静默。
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok, kindTag(q));
    setQ(makeProblem(rngRef.current, lv));
    setRound((r) => r + 1);
  }

  const hint =
    lv === 1
      ? '凑十法：还差几个凑成 10？'
      : lv === 2
        ? '破十法：先拆出 10 再减'
        : lv === 3
          ? '进位加法：两个十格阵合起来'
          : lv === 4
            ? '退位减法：借一个十来减'
            : '混合运算：加加减减两步走';

  return (
    <GameStage className="p-6 text-center">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
      />
      <p className="text-base text-white/60 mb-3">{hint}</p>
      {q.frames.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3 mb-5">
          {q.frames.map((f, i) => (
            <TenFrame key={i} filled={f} />
          ))}
        </div>
      )}
      <div className="text-4xl md:text-5xl font-black text-amber-100 mb-6 py-3">{q.text}</div>
      {/* 拨号盘替代四宫格：孩子要把答案算出来再拨到刻度上，不能靠认按钮位置蒙。 */}
      <DialMachine
        key={round}
        options={q.choices.map(String)}
        variant="dark"
        locked={done}
        onChoose={(index) => pick(q.choices[index])}
      />
      {ga.lowBattery && (
        <p className="mt-3 text-sm font-bold text-rose-300">🪫 电量用完了，本局结算</p>
      )}
    </GameStage>
  );
}
