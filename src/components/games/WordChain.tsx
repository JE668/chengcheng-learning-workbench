'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { lastChar, Q, makeQuestion, LEVEL_TIME, BATTERY } from '@/lib/game-rules/word-chain';
import { chainHeadTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { CharHook } from '@/components/machines/CharHook';

type LastAnswer = { ok: boolean; delta: number; answer: string };

// 词语接龙：尾字找新词。GA 化：确定性种子 + 电量（接错更耗电）+ 连击 + 复盘。
// 答完立刻回显「对/错 + 正确接龙 + 本次加分」，停 0.95 秒再换下一题。
export default function WordChain({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 6701 + 17;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子出题，挂载后换种子。
  const [q, setQ] = useState<Q>(() => makeQuestion(makeRng(baseSeed)));
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  // 机关不会玩时退回按钮选
  const [plain, setPlain] = useState(false);
  const [feedback, setFeedback] = useState<LastAnswer | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ga = useGaRun({ gameId: 'word-chain', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const resetForLevel = useCallback(() => {
    clearTimers();
    rngRef.current = makeRng(getGameSeed('word-chain') ?? Date.now() >>> 0);
    setQ(makeQuestion(rngRef.current));
    setRound(0);
    setFeedback(null);
    setDone(false);
  }, [clearTimers]);

  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [lv]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    clearTimers();
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish, clearTimers]);

  const { time } = useCountdown(LEVEL_TIME[lv - 1], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  useEffect(() => {
    speakZh(q.prompt, 0.8);
  }, [q]);

  function choose(w: string) {
    if (done || feedback) return;
    recordGameAction(w);
    const ok = w === q.correct;
    // 失误点维度：接不上的是哪个尾字
    const delta = ga.answer(ok, chainHeadTag(q));
    setFeedback({ ok, delta, answer: q.correct });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    const promptNow = q.prompt;
    const t = setTimeout(() => {
      setFeedback(null);
      setQ(makeQuestion(rngRef.current, promptNow));
      setRound((r) => r + 1);
    }, 950);
    timersRef.current.push(t);
  }

  return (
    <GameStage testId="word-chain" className="p-4 pb-24 text-center sm:p-6 md:pb-6">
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
          data-testid="wc-round"
          data-count={round}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + (round + 1) + ' 题'}
        </span>
        <span
          data-testid="wc-kind"
          className="rounded-full bg-amber-300/15 px-3 py-1 text-amber-200"
        >
          {chainHeadTag(q)}
        </span>
      </div>
      <p className="mb-2 text-lg text-white/75">
        词语接龙：下一个词要以「
        <span data-testid="wc-head" className="font-extrabold text-sky-300">
          {lastChar(q.prompt)}
        </span>
        」开头
      </p>
      <div
        data-testid="wc-prompt"
        className="mb-1 py-2 text-4xl font-black text-amber-100 md:text-5xl"
      >
        {q.prompt}
      </div>
      <button
        type="button"
        data-testid="wc-hear"
        onClick={() => speakZh(q.prompt, 0.8)}
        className="mb-2 text-2xl"
        aria-label="朗读"
      >
        🔊
      </button>
      <div className="mb-2 flex h-7 items-center justify-center" aria-live="polite">
        {feedback && (
          <p
            data-testid="wc-feedback"
            data-ok={feedback.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-sm font-bold md:text-base ' +
              (feedback.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {feedback.ok ? '✓ 接对了' : '✗ 正确接龙：' + feedback.answer}
            {feedback.ok && (
              <span
                data-testid="wc-pop"
                className="animate-[celebratePop_0.45s_ease-out] rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-amber-950"
              >
                {'+' + feedback.delta}
              </span>
            )}
          </p>
        )}
      </div>
      {plain ? (
        <div className="grid grid-cols-2 gap-3">
          {q.choices.map((w, i) => (
            <button
              key={w}
              type="button"
              data-testid={'wc-choice-' + i}
              data-letter={w}
              onClick={() => choose(w)}
              disabled={!!feedback || done}
              className={
                'rounded-2xl py-5 text-2xl font-black shadow transition ' +
                (feedback && w === q.correct
                  ? 'bg-emerald-600 text-white '
                  : feedback && !feedback.ok && w !== q.correct
                    ? 'bg-white/15 text-white/70 '
                    : 'bg-gradient-to-r from-moko-purple to-moko-violet text-white hover:scale-105 ')
              }
            >
              {w}
            </button>
          ))}
        </div>
      ) : (
        <CharHook
          key={round + ':' + q.prompt}
          head={lastChar(q.prompt)}
          correct={q.correct}
          locked={!!feedback || done}
          onAnswer={choose}
        />
      )}
      <button
        type="button"
        data-testid="machine-fallback"
        onClick={() => setPlain((v) => !v)}
        className="mt-3 text-xs font-bold text-white/60 underline"
      >
        {plain ? '回到接龙挂钩' : '不会玩这个机关？换成按钮选'}
      </button>
      {ga.lowBattery && (
        <p data-testid="wc-low" className="mt-3 text-sm font-bold text-rose-300">
          🪫 电量用完了，本局结算
        </p>
      )}
    </GameStage>
  );
}
