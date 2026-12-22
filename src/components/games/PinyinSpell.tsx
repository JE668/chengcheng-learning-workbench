'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { speakPinyin } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { LEVEL_TIME, BATTERY, Q, makeQ, spellTag } from '@/lib/game-rules/pinyin-spell';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { PinyinBlocks } from '@/components/machines/PinyinBlocks';

type LastAnswer = { ok: boolean; delta: number; answer: string; han: string };

// 拼音拼拼拼：声母积木 + 带声调韵母积木，拼出一个音节；拼成候选音节就判定对错。
// GA 化：确定性种子 + 电量 + 连击 + 答完立刻回显「对/错 + 正确答案与例字 + 本次加分」。
export default function PinyinSpell({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 4507 + 11;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性：固定种子出题（SSR 一致性），挂载后换 URL 种子 / 时间种子。
  const [q, setQ] = useState<Q>(() => makeQ(makeRng(baseSeed)));
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  // 机关不会玩时退回按钮选：老师/家长陪同，或键盘操作不便时用
  const [plain, setPlain] = useState(false);
  const [last, setLast] = useState<LastAnswer | null>(null);
  const ga = useGaRun({ gameId: 'pinyin-spell', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const resetForLevel = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('pinyin-spell') ?? Date.now() >>> 0);
    setQ(makeQ(rngRef.current));
    setRound(0);
    setLast(null);
    setDone(false);
  }, []);

  // 挂载后换成 URL 种子 / 时间种子；换档时重出一题（每档题面不同，靠 rng 序列区分）。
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

  // 每题自动朗读一次（借同音汉字发音，声调天然正确）。
  useEffect(() => {
    speakPinyin(q.target, q.t + 1, q.han[q.t]);
  }, [q]);

  function pick(form: string) {
    if (done) return;
    recordGameAction(form);
    const ok = form === q.target;
    const prev = q;
    const delta = ga.answer(ok, spellTag(q));
    setLast({ ok, delta, answer: prev.target, han: prev.han[prev.t] });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    setQ(makeQ(rngRef.current));
    setRound((r) => r + 1);
  }

  return (
    <GameStage testId="pinyin-spell" className="p-4 pb-24 text-center sm:p-6 md:pb-6">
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
          data-testid="ps-round"
          data-count={round}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + (round + 1) + ' 题'}
        </span>
        <span
          data-testid="ps-kind"
          className="rounded-full bg-amber-300/15 px-3 py-1 text-amber-200"
        >
          {spellTag(q)}
        </span>
      </div>
      <p className="mb-2 text-base text-white/60">声母 ＋ 韵母(带声调) ＝ 拼出一个音节</p>
      <div
        data-testid="ps-prompt"
        className="mb-1 py-2 text-3xl font-black text-amber-100 md:text-4xl"
      >
        {q.init} ＋ {q.toneFinal} ＝ ?
      </div>
      <button
        type="button"
        data-testid="ps-hear"
        onClick={() => speakPinyin(q.target, q.t + 1, q.han[q.t])}
        className="mb-2 text-3xl"
        aria-label="听一听"
      >
        🔊
      </button>
      <div className="mb-2 flex h-7 items-center justify-center" aria-live="polite">
        {last && (
          <p
            data-testid="ps-feedback"
            data-ok={last.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-sm font-bold md:text-base ' +
              (last.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {last.ok
              ? '✓ 拼对了 ' + last.answer
              : '✗ 正确答案是 ' + last.answer + '（' + last.han + '）'}
            {last.ok && (
              <span
                data-testid="ps-pop"
                className="animate-[celebratePop_0.45s_ease-out] rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-amber-950"
              >
                {'+' + last.delta}
              </span>
            )}
          </p>
        )}
      </div>
      {plain ? (
        <div className="grid grid-cols-2 gap-3">
          {q.options.map((f) => (
            <button
              key={f}
              type="button"
              data-testid={'ps-choice-' + f}
              data-letter={f}
              disabled={done}
              onClick={() => pick(f)}
              className="rounded-2xl bg-gradient-to-r from-moko-purple to-moko-violet py-5 text-3xl font-black text-white shadow transition hover:scale-105 active:scale-95 disabled:opacity-40"
            >
              {f}
            </button>
          ))}
        </div>
      ) : (
        <PinyinBlocks
          key={round}
          init={q.init}
          final={q.toneFinal}
          options={q.options}
          locked={done}
          onAnswer={pick}
        />
      )}
      <button
        type="button"
        data-testid="machine-fallback"
        onClick={() => setPlain((v) => !v)}
        className="mt-3 text-xs font-bold text-white/60 underline"
      >
        {plain ? '回到拼音积木' : '不会玩这个机关？换成按钮选'}
      </button>
      {ga.lowBattery && (
        <p data-testid="ps-low" className="mt-3 text-sm font-bold text-rose-300">
          🪫 电量用完了，本局结算
        </p>
      )}
    </GameStage>
  );
}
