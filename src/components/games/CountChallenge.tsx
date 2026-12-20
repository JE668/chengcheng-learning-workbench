'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { CountBoard } from '@/components/machines/CountBoard';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, makeRound, TIME, TOTAL, BATTERY, countTag } from '@/lib/game-rules/count-challenge';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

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
  const [round, setRound] = useState(() => makeRound(makeRng(baseLevel * 131 + 7), baseLevel));
  const [levelState, setLevelState] = useState(baseLevel);
  const [input, setInput] = useState('');
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(false);
  const [lastOk, setLastOk] = useState<boolean | null>(null);
  const rngRef = useRef<Rng>(makeRng(baseLevel * 131 + 7));
  const ga = useGaRun({ gameId: 'count-challenge', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('count-challenge') ?? Date.now() >>> 0);
    setRound(makeRound(rngRef.current, baseLevel));
  }, [baseLevel]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  /** 数数机关直接给出「数到几」，跳数题仍然是输入框，两条路共用同一套判定。 */
  function submitValue(value: number) {
    if (done) return;
    recordGameAction(value);
    const ok = value === round.count;
    setLastOk(ok);
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok, countTag(round));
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
    <GameStage className="p-6 text-center">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={idx + 1 + '/' + TOTAL}
      />
      <p className="text-xl font-bold text-amber-100 mb-4">{round.prompt}</p>
      {round.type === 'count' && (
        // 只渲染星星一种符号：题意「数星星」= 图形总数，可数（上限 12）。
        // key 用 idx：换题时机关复位，上一题数过的星星不会带过来。
        <div className="mb-6">
          <CountBoard key={idx} count={round.count} disabled={done} onCommit={submitValue} />
        </div>
      )}
      {round.type === 'skip' && (
        <div className="text-3xl font-black text-amber-200 mb-6 flex justify-center gap-3">
          {round.seq.slice(0, -1).map((n, i) => (
            <span key={i}>{n}</span>
          ))}
          <span className="text-rose-300">?</span>
        </div>
      )}
      {round.type === 'skip' && (
        <div className="flex justify-center gap-3">
          <input
            type="number"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            className="w-32 text-center text-3xl font-black rounded-2xl border-4 border-moko-pink bg-white/10 py-2 text-white"
            placeholder="?"
            aria-label="答案"
          />
          <button
            onClick={submit}
            className="px-8 py-3 bg-gradient-to-r from-moko-purple to-moko-violet text-white text-xl font-extrabold rounded-full shadow hover:scale-105 transition"
          >
            提交
          </button>
        </div>
      )}
      {lastOk !== null && (
        <p className={`mt-3 text-base font-bold ${lastOk ? 'text-emerald-300' : 'text-rose-300'}`}>
          {lastOk ? '✅ 答对啦，电量回了一点' : '再数一遍试试～'}
        </p>
      )}
    </GameStage>
  );
}
