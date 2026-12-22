'use client';

import { useCallback, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { CountBoard } from '@/components/machines/CountBoard';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, makeRound, TIME, TOTAL, BATTERY, countTag } from '@/lib/game-rules/count-challenge';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

type LastAnswer = { ok: boolean; delta: number; answer: number };

// 数数挑战：一个一个数星星（数数机关直接报「数到几」）/ 跳着数（找规律填下一个数）。
// GA 化：确定性种子 + 电量 + 连击 + 答完立刻回显「对/错 + 正确答案 + 本次加分」。
export default function CountChallenge({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseLevel = lv * 3;
  // 首帧确定性：固定种子出题，挂载后再换种子（避免 SSR hydration 不一致）。
  const baseSeed = baseLevel * 131 + 7;
  const [round, setRound] = useState(() => makeRound(makeRng(baseSeed), baseLevel));
  const [levelState, setLevelState] = useState(baseLevel);
  const [input, setInput] = useState('');
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(false);
  const [last, setLast] = useState<LastAnswer | null>(null);
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  const ga = useGaRun({ gameId: 'count-challenge', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const resetForLevel = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('count-challenge') ?? Date.now() >>> 0);
    setRound(makeRound(rngRef.current, baseLevel));
    setLevelState(baseLevel);
    setInput('');
    setIdx(0);
    setLast(null);
    setDone(false);
  }, [baseLevel]);

  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [lv]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  /** 数数机关直接给出「数到几」，跳数题仍然是输入框，两条路共用同一套判定。 */
  function submitValue(value: number) {
    if (done) return;
    recordGameAction(value);
    const ok = value === round.count;
    const delta = ga.answer(ok, countTag(round));
    setLast({ ok, delta, answer: round.count });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (idx + 1 >= TOTAL) {
      finish();
      return;
    }
    // 每答对一题难度 +1，答错不升级（回落到同档再来一次）
    const nextLevel = Math.min(9, ok ? levelState + 1 : levelState);
    setLevelState(nextLevel);
    setRound(makeRound(rngRef.current, nextLevel));
    setInput('');
    setIdx(idx + 1);
  }

  function submit() {
    if (input.trim() === '') return;
    submitValue(Number(input));
  }

  return (
    <GameStage testId="count-challenge" className="p-4 pb-24 text-center sm:p-6 md:pb-6">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={Math.min(idx + 1, TOTAL) + '/' + TOTAL}
      />
      <div className="mb-2 flex items-center justify-center gap-2 text-xs font-bold">
        <span
          data-testid="cc-round"
          data-count={idx}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + Math.min(idx + 1, TOTAL) + ' / ' + TOTAL + ' 题'}
        </span>
        <span
          data-testid="cc-kind"
          className="rounded-full bg-amber-300/15 px-3 py-1 text-amber-200"
        >
          {countTag(round)}
        </span>
      </div>
      <p data-testid="cc-prompt" className="mb-2 text-xl font-bold text-amber-100">
        {round.prompt}
      </p>
      <div className="mb-3 flex h-7 items-center justify-center" aria-live="polite">
        {last && (
          <p
            data-testid="cc-feedback"
            data-ok={last.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-sm font-bold md:text-base ' +
              (last.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {last.ok ? '✓ 答对了' : '✗ 正确答案是 ' + last.answer}
            {last.ok && (
              <span
                data-testid="cc-pop"
                className="animate-[celebratePop_0.45s_ease-out] rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-amber-950"
              >
                {'+' + last.delta}
              </span>
            )}
          </p>
        )}
      </div>
      {round.type === 'count' && (
        // 只渲染星星一种符号：题意「数星星」= 图形总数，可数（上限 12）。
        // key 用 idx：换题时机关复位，上一题数过的星星不会带过来。
        <div className="mb-4">
          <CountBoard key={idx} count={round.count} disabled={done} onCommit={submitValue} />
        </div>
      )}
      {round.type === 'skip' && (
        <>
          <div
            data-testid="cc-seq"
            className="mb-5 flex justify-center gap-3 text-3xl font-black text-amber-200"
          >
            {round.seq.slice(0, -1).map((n, i) => (
              <span key={i}>{n}</span>
            ))}
            <span className="text-rose-300">?</span>
          </div>
          <div className="flex justify-center gap-3">
            <input
              type="number"
              data-testid="cc-input"
              value={input}
              disabled={done}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              className="w-32 rounded-2xl border-4 border-moko-pink bg-white/10 py-2 text-center text-3xl font-black text-white disabled:opacity-40"
              placeholder="?"
              aria-label="答案"
            />
            <button
              type="button"
              data-testid="cc-submit"
              onClick={submit}
              disabled={done}
              className="rounded-full bg-gradient-to-r from-moko-purple to-moko-violet px-8 py-3 text-xl font-extrabold text-white shadow transition hover:scale-105 disabled:opacity-40"
            >
              提交
            </button>
          </div>
        </>
      )}
      {ga.lowBattery && (
        <p data-testid="cc-low" className="mt-3 text-sm font-bold text-rose-300">
          🪫 电量用完了，本局结算
        </p>
      )}
    </GameStage>
  );
}
