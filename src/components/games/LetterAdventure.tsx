'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const al = 'abcdefghijklmnopqrstuvwxyz';

type Round = { seq: string[]; hiddenAt: number; answer: string; choices: string[] };

/** 生成一题「字母表挖空」（确定性）。 */
export function makeRound(
  rng: ReturnType<typeof makeRng>,
  mode: 'upper' | 'lower' | 'mixed'
): Round {
  const pool = mode === 'upper' ? AL : mode === 'lower' ? al : rng.chance(0.5) ? AL : al;
  const idx = rng.int(2, pool.length - 3);
  const seq = pool.slice(idx - 2, idx + 3).split('');
  const hiddenAt = 2;
  const answer = seq[hiddenAt];
  const others = pool.split('').filter((c) => c !== answer);
  const choices = rng.shuffle([answer, ...rng.shuffle(others).slice(0, 3)]);
  return { seq, hiddenAt, answer, choices };
}

const MODE: Record<number, 'upper' | 'lower' | 'mixed'> = { 1: 'upper', 2: 'lower', 3: 'mixed' };
const TOTAL: Record<number, number> = { 1: 12, 2: 14, 3: 16 };
const TIME: Record<number, number> = { 1: 90, 2: 80, 3: 70 };
const BATTERY = 10;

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
  const ga = useGaRun({ gameId: 'letter-adventure', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(seedFromUrl() ?? Date.now() >>> 0);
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
    const ok = l === round.answer;
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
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
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={idx + 1 + '/' + total}
      />
      <p className="text-gray-600 mb-4">找出空缺的字母</p>
      <div className="flex justify-center gap-2 md:gap-4 mb-8 text-3xl md:text-5xl font-black text-violet-900">
        {round.seq.map((c, i) => (
          <div
            key={i}
            className={`w-14 h-14 md:w-20 md:h-20 rounded-xl flex items-center justify-center shadow ${
              i === round.hiddenAt ? 'bg-pink-600 text-white' : 'bg-yellow-100'
            }`}
          >
            {i === round.hiddenAt ? '?' : c}
          </div>
        ))}
      </div>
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
    </div>
  );
}
