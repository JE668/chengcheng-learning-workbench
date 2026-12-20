'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { Round, makeRound, MODE, TOTAL, TIME, BATTERY } from '@/lib/game-rules/letter-adventure';
import { letterCaseTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { LetterWheel } from '@/components/machines/LetterWheel';

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LOWER = UPPER.map((c) => c.toLowerCase());

// 字母大冒险：找出字母表里空缺的那个字母。
// GA 化：确定性种子 + 电量 + 连击 + 一局复盘（结算含剩余时间奖励）。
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
  const ga = useGaRun({ gameId: 'letter-adventure', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('letter-adventure') ?? Date.now() >>> 0);
    setRound(makeRound(rngRef.current, mode));
    setIdx(0);
  }, [mode]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function pick(l: string) {
    if (done) return;
    recordGameAction(l);
    const ok = l === round.answer;
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    // 失误点维度：大小写混着练最容易乱
    ga.answer(ok, letterCaseTag(round.answer));
    if (idx + 1 >= total) {
      // 剩余时间奖励：答完全部题时把秒数折成分数（GA 的「越稳越快越值」）。
      ga.finish(time);
      setDone(true);
    } else {
      setIdx(idx + 1);
      setRound(makeRound(rngRef.current, mode));
    }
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
        extra={idx + 1 + '/' + total}
      />
      <p className="text-white/75 mb-4">找出空缺的字母</p>
      <div className="flex justify-center gap-2 md:gap-4 mb-8 text-3xl md:text-5xl font-black text-amber-100">
        {round.seq.map((c, i) => (
          <div
            key={i}
            className={`w-14 h-14 md:w-20 md:h-20 rounded-xl flex items-center justify-center shadow ${
              i === round.hiddenAt ? 'bg-pink-600 text-white' : 'bg-yellow-100 text-violet-900'
            }`}
          >
            {i === round.hiddenAt ? '?' : c}
          </div>
        ))}
      </div>
      {plain ? (
        <div className="flex justify-center gap-3 flex-wrap">
          {round.choices.map((c) => (
            <button
              key={c}
              onClick={() => pick(c)}
              className="w-16 h-16 md:w-20 md:h-20 text-3xl font-black rounded-2xl bg-gradient-to-r from-moko-yellow to-moko-gold text-white shadow hover:scale-110 transition"
            >
              {c}
            </button>
          ))}
        </div>
      ) : (
        <LetterWheel
          key={round.seq.join('')}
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
    </GameStage>
  );
}
