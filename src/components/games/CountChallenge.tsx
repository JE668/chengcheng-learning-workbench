'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

type Rng = ReturnType<typeof makeRng>;
type Round =
  | { type: 'count'; count: number; prompt: string }
  | { type: 'skip'; count: number; prompt: string; seq: number[] };

export function makeRound(rng: Rng, level: number): Round {
  if (level <= 3) {
    // 第四轮 D+E 审查：上限从 20 降到 12 —— 此前高分支渲染 ⭐/🌙 交替图形，
    // 按「数星星」的题意数永远不等于答案（星星只有一半）。
    const count = rng.int(1, 12);
    return { type: 'count', count, prompt: '数一数有多少颗星星？' };
  } else if (level <= 6) {
    const start = rng.int(1, 10);
    const step = rng.pick([2, 5]);
    const seq = Array.from({ length: 5 }, (_, i) => start + i * step);
    return {
      type: 'skip',
      count: seq[seq.length - 1],
      prompt: `从 ${start} 开始，每次加 ${step}，最后一个数是几？`,
      seq,
    };
  }
  // 高分支改为等差数列续数（原「数 21~50 个月亮」最多渲染 40 个图形，
  // 51~60 只显示「+N」文本，孩子无法数出来 —— 不可解题）。
  const start = rng.int(2, 10);
  const step = rng.pick([3, 4, 5]);
  const seq = Array.from({ length: 4 }, (_, i) => start + i * step);
  return {
    type: 'skip',
    count: seq[seq.length - 1],
    prompt: `从 ${start} 开始，每次加 ${step}，最后一个数是几？`,
    seq,
  };
}

const TIME: Record<number, number> = { 1: 100, 2: 90, 3: 80 };
const TOTAL = 10;
const BATTERY = 10;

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
    rngRef.current = makeRng(seedFromUrl() ?? Date.now() >>> 0);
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

  function submit() {
    if (done || input.trim() === '') return;
    const ok = Number(input) === round.count;
    setLastOk(ok);
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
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

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={idx + 1 + '/' + TOTAL}
      />
      <p className="text-xl font-bold text-violet-900 mb-4">{round.prompt}</p>
      {round.type === 'count' && (
        <div className="flex flex-wrap justify-center gap-2 mb-6 text-3xl">
          {/* 只渲染星星一种符号：题意「数星星」= 图形总数，可数（上限 12）。 */}
          {Array.from({ length: round.count }, (_, i) => (
            <span key={i}>⭐</span>
          ))}
        </div>
      )}
      {round.type === 'skip' && (
        <div className="text-3xl font-black text-amber-700 mb-6 flex justify-center gap-3">
          {round.seq.slice(0, -1).map((n, i) => (
            <span key={i}>{n}</span>
          ))}
          <span className="text-rose-600">?</span>
        </div>
      )}
      <div className="flex justify-center gap-3">
        <input
          type="number"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          className="w-32 text-center text-3xl font-black rounded-2xl border-4 border-moko-pink py-2"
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
      {lastOk !== null && (
        <p className={`mt-3 text-base font-bold ${lastOk ? 'text-green-600' : 'text-red-500'}`}>
          {lastOk ? '✅ 答对啦，电量回了一点' : '再数一遍试试～'}
        </p>
      )}
    </div>
  );
}
