'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { lastChar, Q, makeQuestion, LEVEL_TIME, BATTERY } from '@/lib/game-rules/word-chain';
import { chainHeadTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { CharHook } from '@/components/machines/CharHook';

// 词语接龙：尾字找新词。GA 化：确定性种子 + 电量（接错更耗电）+ 连击 + 复盘。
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
  const [done, setDone] = useState(false);
  // 机关不会玩时退回按钮选
  const [plain, setPlain] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean } | null>(null);
  const ga = useGaRun({ gameId: 'word-chain', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('word-chain') ?? Date.now() >>> 0);
    setQ(makeQuestion(rngRef.current));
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

  useEffect(() => {
    speakZh(q.prompt, 0.8);
  }, [q]);

  function choose(w: string) {
    if (done || feedback) return;
    recordGameAction(w);
    const ok = w === q.correct;
    setFeedback({ ok });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    // 失误点维度：接不上的是哪个尾字
    ga.answer(ok, chainHeadTag(q));
    setTimeout(() => {
      setFeedback(null);
      setQ(makeQuestion(rngRef.current, q.prompt));
    }, 950);
  }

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
      <p className="text-lg text-white/75 mb-2">
        词语接龙：下一个词要以「
        <span className="font-extrabold text-sky-300">{lastChar(q.prompt)}</span>」开头
      </p>
      <div className="text-4xl md:text-5xl font-black text-amber-100 mb-2 py-3">{q.prompt}</div>
      <button onClick={() => speakZh(q.prompt, 0.8)} className="mb-5 text-2xl" aria-label="朗读">
        🔊
      </button>
      {plain ? (
        <div className="grid grid-cols-2 gap-3">
          {q.choices.map((w) => (
            <button
              key={w}
              onClick={() => choose(w)}
              disabled={!!feedback}
              className={`py-5 rounded-2xl text-2xl font-black shadow transition ${
                feedback && w === q.correct
                  ? 'bg-emerald-600 text-white'
                  : feedback && !feedback.ok && w !== q.correct
                    ? 'bg-white/15 text-white/70'
                    : 'bg-gradient-to-r from-moko-purple to-moko-violet text-white hover:scale-105'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      ) : (
        <CharHook
          key={q.prompt}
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
      {feedback && (
        <p
          className={`text-lg font-bold mt-3 ${feedback.ok ? 'text-emerald-300' : 'text-rose-300'}`}
        >
          {feedback.ok ? '✅ 接对啦！' : `正确接龙：${q.correct}`}
        </p>
      )}
    </GameStage>
  );
}
