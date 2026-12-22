'use client';

import { useCallback, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { DialMachine } from '@/components/machines/DialMachine';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, Q, makeProblem, LEVEL_TIME, BATTERY, kindTag } from '@/lib/game-rules/make-ten';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 十格阵：每阵 10 格，前 filled 格亮起（凑十/破十时一眼看出「还差几格」）。
function TenFrame({ filled, testId }: { filled: number; testId: string }) {
  const cells = Array.from({ length: 10 }, (_, i) => i < filled);
  return (
    <div
      data-testid={testId}
      data-filled={filled}
      data-total={10}
      className="inline-grid grid-cols-5 gap-1.5 rounded-2xl bg-white/10 p-3 ring-1 ring-white/10"
    >
      {cells.map((on, i) => (
        <div
          key={i}
          data-on={on ? '1' : '0'}
          className={
            'flex h-8 w-8 items-center justify-center rounded-full text-lg transition-all duration-300 md:h-10 md:w-10 ' +
            (on
              ? 'scale-100 bg-sky-700 text-white'
              : 'border-2 border-dashed border-white/30 text-white/60')
          }
        >
          {on ? '●' : ''}
        </div>
      ))}
    </div>
  );
}

const HINTS = [
  '凑十法：还差几个凑成 10？',
  '破十法：先拆出 10 再减',
  '进位加法：两个十格阵合起来',
  '退位减法：借一个十来减',
  '混合运算：加加减减两步走',
];

// 十格阵魔法屋：凑十法（L1）/ 破十法（L2）/ 进位加法（L3）/ 退位减法（L4）/ 混合（L5）。
// GA 化升级：确定性种子（?seed= 可复跑）、魔法电池（每答耗电、答对回电、连击更省）、
// 拨号盘机关（答案要自己算出来再拨到刻度上）、答完立刻回显「对/错 + 正确答案」。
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
  const [last, setLast] = useState<{ ok: boolean; delta: number; answer: number } | null>(null);
  const ga = useGaRun({ gameId: 'make-ten', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const resetForLevel = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('make-ten') ?? Date.now() >>> 0);
    setQ(makeProblem(rngRef.current, lv));
    setRound(0);
    setLast(null);
  }, [lv]);

  // 挂载后换成 URL 种子 / 时间种子；换档时重出一题。
  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [lv]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  const { time } = useCountdown(LEVEL_TIME[lv - 1], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function pick(n: number) {
    if (done) return;
    recordGameAction(n);
    const ok = n === q.answer;
    const delta = ga.answer(ok, kindTag(q));
    setLast({ ok, delta, answer: q.answer });
    // 🚀 即时反馈：SFX (<50ms) + 触觉。try 包裹：jsdom 无 AudioContext 时静默。
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    setQ(makeProblem(rngRef.current, lv));
    setRound((r) => r + 1);
  }

  const hint = HINTS[lv - 1] ?? HINTS[0];

  return (
    // 底部留出手机固定底栏的高度，否则「确认拨号」会被底栏盖住点不到。
    <GameStage testId="make-ten" className="p-4 pb-24 text-center sm:p-6 md:pb-6">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
      />
      <div className="mb-2 flex items-center justify-center gap-2 text-xs font-bold">
        <span
          data-testid="mt-round"
          data-count={round}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + (round + 1) + ' 题'}
        </span>
        <span
          data-testid="mt-kind"
          className="rounded-full bg-amber-300/15 px-3 py-1 text-amber-200"
        >
          {kindTag(q)}
        </span>
      </div>
      <p data-testid="mt-hint" className="mb-3 text-sm text-white/75 sm:text-base">
        {hint}
      </p>
      {q.frames.length > 0 && (
        <div data-testid="mt-frames" className="mb-4 flex flex-wrap justify-center gap-3">
          {q.frames.map((f, i) => (
            <TenFrame key={i} filled={f} testId={'mt-frame-' + i} />
          ))}
        </div>
      )}
      <div
        data-testid="mt-problem"
        className="mx-auto mb-3 w-fit rounded-2xl bg-black/25 px-4 py-3 font-mono text-4xl font-black text-amber-100 md:text-5xl"
      >
        {q.text}
      </div>
      <div className="mb-1 flex h-7 items-center justify-center" aria-live="polite">
        {last && (
          <p
            data-testid="mt-feedback"
            data-ok={last.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-sm font-bold md:text-base ' +
              (last.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {last.ok ? '✓ 答对了' : '✗ 正确答案是 ' + last.answer}
            {last.ok && (
              <span
                data-testid="mt-pop"
                className={
                  'animate-[celebratePop_0.45s_ease-out] rounded-full px-2 py-0.5 text-xs font-black ' +
                  'bg-amber-300 text-amber-950'
                }
              >
                {'+' + last.delta}
              </span>
            )}
          </p>
        )}
      </div>
      {/* 拨号盘替代四宫格：孩子要把答案算出来再拨到刻度上，不能靠认按钮位置蒙。 */}
      <DialMachine
        key={round}
        options={q.choices.map(String)}
        variant="dark"
        locked={done}
        onChoose={(index) => pick(q.choices[index])}
      />
      {ga.lowBattery && (
        <p data-testid="mt-low" className="mt-3 text-sm font-bold text-rose-300">
          🪫 电量用完了，本局结算
        </p>
      )}
    </GameStage>
  );
}
