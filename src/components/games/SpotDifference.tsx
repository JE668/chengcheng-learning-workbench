'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh, praise } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { TOTAL_ROUNDS, BATTERY, Rng, Round, makeRound } from '@/lib/game-rules/spot-difference';
import { panelTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 找不同：左右两幅图只有一处不同。
// GA 化：确定性题面、好奇电量（点错耗电、找对回电）、连击、一局复盘。
export default function SpotDifference({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 1301 + 37;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子出题，挂载后换种子。
  const [r, setR] = useState<Round>(() => makeRound(makeRng(baseSeed), lv));
  const [round, setRound] = useState(0);
  const [found, setFound] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState<{ panel: 'l' | 'r'; i: number } | null>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'spot-difference', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('spot-difference') ?? Date.now() >>> 0);
    setR(makeRound(rngRef.current, lv));
    setRound(0);
  }, [lv]);

  useEffect(
    () => () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
    },
    []
  );

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function tap(panel: 'l' | 'r', i: number) {
    if (found || done) return;
    recordGameAction(i);
    if (i === r.diff) {
      setFound(true);
      ga.answer(true, panelTag(panel));
      try {
        sfxCorrect();
        navigator.vibrate?.(30);
      } catch {}
      speakZh('找到啦！你眼睛真尖！');
      praise();
      setTimeout(() => {
        if (round + 1 >= TOTAL_ROUNDS) finish();
        else {
          setRound((x) => x + 1);
          setR(makeRound(rngRef.current, lv));
          setFound(false);
        }
      }, 1200);
    } else {
      setMistakes((m) => m + 1);
      // 失误点维度：看错的是哪一边
      ga.answer(false, panelTag(panel));
      setShake({ panel, i });
      try {
        sfxWrong();
        navigator.vibrate?.([30, 30, 30]);
      } catch {}
      speakZh('这里一样哦，再找找不一样的～', 0.85);
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      shakeTimer.current = setTimeout(() => setShake(null), 600);
    }
  }

  const cell = (panel: 'l' | 'r', i: number) => {
    const emoji = panel === 'l' ? r.left[i] : r.right[i];
    const isShake = shake?.panel === panel && shake.i === i;
    return (
      <button
        key={panel + '-' + i}
        onClick={() => tap(panel, i)}
        disabled={found}
        className={
          'aspect-square flex items-center justify-center text-2xl sm:text-3xl rounded-xl bg-white border-2 border-moko-purple/20 shadow active:scale-90 transition ' +
          (isShake ? 'animate-pulse border-red-400' : '')
        }
      >
        {emoji}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={Math.min(round + 1, TOTAL_ROUNDS) + '/' + TOTAL_ROUNDS + ' · 点错 ' + mistakes}
      />
      <div className="rounded-2xl p-3 bg-gradient-to-br from-moko-purple to-moko-violet text-white text-center shadow">
        <p className="font-bold">🔍 好奇萌可：左右两幅图只有一处不一样，圈出它！</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl p-2 bg-white shadow border-2 border-moko-purple/20">
          <div className="text-center text-xs font-bold text-violet-900 mb-1">左图</div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: 'repeat(' + r.cols + ', minmax(0, 1fr))' }}
          >
            {r.left.map((_, i) => cell('l', i))}
          </div>
        </div>
        <div className="rounded-2xl p-2 bg-white shadow border-2 border-moko-purple/20">
          <div className="text-center text-xs font-bold text-violet-900 mb-1">右图</div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: 'repeat(' + r.cols + ', minmax(0, 1fr))' }}
          >
            {r.right.map((_, i) => cell('r', i))}
          </div>
        </div>
      </div>
      {found && <p className="text-center font-black text-green-600">🎉 找到啦！下一组马上来～</p>}
    </div>
  );
}
