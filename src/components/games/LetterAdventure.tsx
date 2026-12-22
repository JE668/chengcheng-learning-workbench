'use client';

import { useCallback, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { Round, makeRound, MODE, TOTAL, TIME, BATTERY } from '@/lib/game-rules/letter-adventure';
import { letterCaseTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { LetterWheel } from '@/components/machines/LetterWheel';

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LOWER = UPPER.map((c) => c.toLowerCase());
const MODE_LABEL: Record<string, string> = {
  upper: '大写字母',
  lower: '小写字母',
  mixed: '大小写混合',
};

type LastAnswer = { ok: boolean; delta: number; answer: string };

// 字母大冒险：找出字母表里空缺的那个字母。
// GA 化：确定性种子 + 电量 + 连击 + 一局复盘（结算含剩余时间奖励）。
// 答完立刻回显「对/错 + 正确答案 + 本次加分」，答完全部题把剩余秒数折成分数。
export default function LetterAdventure({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const mode = MODE[lv];
  const total = TOTAL[lv];
  const baseSeed = lv * 5501 + 29;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子出题，挂载后换种子。
  const [round, setRound] = useState<Round>(() => makeRound(makeRng(baseSeed), mode));
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(false);
  // 机关不会玩时退回按钮选
  const [plain, setPlain] = useState(false);
  const [last, setLast] = useState<LastAnswer | null>(null);
  const ga = useGaRun({ gameId: 'letter-adventure', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const resetForLevel = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('letter-adventure') ?? Date.now() >>> 0);
    setRound(makeRound(rngRef.current, mode));
    setIdx(0);
    setLast(null);
    setDone(false);
  }, [mode]);

  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [mode]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function pick(l: string) {
    if (done) return;
    recordGameAction(l);
    const ok = l === round.answer;
    // 失误点维度：大小写混着练最容易乱
    const delta = ga.answer(ok, letterCaseTag(round.answer));
    setLast({ ok, delta, answer: round.answer });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (idx + 1 >= total) {
      // 剩余时间奖励：答完全部题时把秒数折成分数（GA 的「越稳越快越值」）。
      gaFinish(time);
      setDone(true);
      return;
    }
    setRound(makeRound(rngRef.current, mode));
    setIdx(idx + 1);
  }

  return (
    <GameStage testId="letter-adventure" className="p-4 pb-24 text-center sm:p-6 md:pb-6">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={Math.min(idx + 1, total) + '/' + total}
      />
      <div className="mb-2 flex items-center justify-center gap-2 text-xs font-bold">
        <span
          data-testid="la-round"
          data-count={idx}
          className="rounded-full bg-white/10 px-3 py-1 text-white/85"
        >
          {'第 ' + Math.min(idx + 1, total) + ' / ' + total + ' 题'}
        </span>
        <span
          data-testid="la-kind"
          className="rounded-full bg-amber-300/15 px-3 py-1 text-amber-200"
        >
          {MODE_LABEL[mode]}
        </span>
      </div>
      <p className="mb-3 text-white/75">找出空缺的字母</p>
      <div
        data-testid="la-seq"
        className="mb-4 flex justify-center gap-2 text-3xl font-black text-amber-100 md:gap-4 md:text-5xl"
      >
        {round.seq.map((c, i) => (
          <div
            key={i}
            data-testid={'la-cell-' + i}
            data-hidden={i === round.hiddenAt ? '1' : '0'}
            className={
              'flex h-14 w-14 items-center justify-center rounded-xl shadow md:h-20 md:w-20 ' +
              (i === round.hiddenAt ? 'bg-pink-600 text-white' : 'bg-yellow-100 text-violet-900')
            }
          >
            {i === round.hiddenAt ? '?' : c}
          </div>
        ))}
      </div>
      <div className="mb-3 flex h-7 items-center justify-center" aria-live="polite">
        {last && (
          <p
            data-testid="la-feedback"
            data-ok={last.ok ? '1' : '0'}
            className={
              'flex items-center gap-2 text-sm font-bold md:text-base ' +
              (last.ok ? 'text-emerald-300' : 'text-rose-300')
            }
          >
            {last.ok ? '✓ 答对了' : '✗ 正确答案是 ' + last.answer}
            {last.ok && (
              <span
                data-testid="la-pop"
                className="animate-[celebratePop_0.45s_ease-out] rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-amber-950"
              >
                {'+' + last.delta}
              </span>
            )}
          </p>
        )}
      </div>
      {plain ? (
        <div className="flex flex-wrap justify-center gap-3">
          {round.choices.map((c, i) => (
            <button
              key={c}
              type="button"
              data-testid={'la-choice-' + i}
              data-letter={c}
              disabled={done}
              onClick={() => pick(c)}
              className="h-16 w-16 rounded-2xl bg-gradient-to-r from-moko-yellow to-moko-gold text-3xl font-black text-white shadow transition hover:scale-110 disabled:opacity-40 md:h-20 md:w-20"
            >
              {c}
            </button>
          ))}
        </div>
      ) : (
        <LetterWheel
          key={idx + ':' + round.seq.join('')}
          letters={round.seq[0] === round.seq[0].toUpperCase() ? UPPER : LOWER}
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
        {plain ? '回到字母转盘' : '不会玩这个机关？换成按钮选'}
      </button>
      {ga.lowBattery && (
        <p data-testid="la-low" className="mt-3 text-sm font-bold text-rose-300">
          🪫 电量用完了，本局结算
        </p>
      )}
    </GameStage>
  );
}
