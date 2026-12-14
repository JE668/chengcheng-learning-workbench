'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { useUpdateEffect } from '@/lib/use-mount-effect';

type Rng = ReturnType<typeof makeRng>;

type Q = {
  kind: 'compose' | 'break' | 'carry' | 'borrow' | 'mixed';
  text: string;
  frames: number[]; // 每个十格阵已填点数（每阵 10 格）
  answer: number;
  choices: number[];
};

/** 在 [min,max] 里造 4 个互不重复、且都 ≥0 的选项（正确项必在其中）。 */
function makeChoices(rng: Rng, answer: number, min: number, max: number): number[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < 4 && guard++ < 200) {
    const d = rng.int(min, max);
    if (d >= 0) set.add(d);
  }
  return rng.shuffle([...set]);
}

// L1：凑十法：a + ? = 10（或 ? + a = 10）
function makeComposeProblem(rng: Rng): Q {
  const n = rng.int(1, 9);
  const answer = 10 - n;
  const flip = rng.chance(0.5);
  const text = flip ? `${n} + ? = 10` : `? + ${n} = 10`;
  const pool: number[] = [];
  for (let d = 1; d <= 9; d++) if (d !== answer) pool.push(d);
  const choices = rng.shuffle([answer, ...rng.shuffle(pool).slice(0, 3)]);
  return { kind: 'compose', text, frames: [n], answer, choices };
}
// L2：破十法：退位减法 11~18 - s（个位比减数小，需拆 10）
function makeBreakProblem(rng: Rng): Q {
  const M = rng.int(11, 18);
  const r = M % 10; // 1..8
  const s = rng.int(r + 1, 9);
  const answer = M - s;
  return {
    kind: 'break',
    text: `${M} − ${s} = ?`,
    frames: [10, r],
    answer,
    choices: makeChoices(rng, answer, 0, 9),
  };
}
// L3：进位加法：a + b，a,b 各 6~9，和 11~18
function makeCarryProblem(rng: Rng): Q {
  const a = rng.int(6, 9);
  const b = rng.int(6, 9);
  const answer = a + b;
  return {
    kind: 'carry',
    text: `${a} + ${b} = ?`,
    frames: [a, b],
    answer,
    choices: makeChoices(rng, answer, 9, 18),
  };
}
// L4：退位减法（两位数减一位数，个位不够减需借位）20~49 范围
function makeBorrowProblem(rng: Rng): Q {
  const tens = rng.int(2, 4);
  const ones = rng.int(0, 8);
  const M = tens * 10 + ones;
  const s = rng.int(ones + 1, 9);
  const answer = M - s;
  return {
    kind: 'borrow',
    text: `${M} − ${s} = ?`,
    frames: [],
    answer,
    choices: makeChoices(rng, answer, 10, 39),
  };
}
// L5：混合运算（两步，20 以内加减混合）
function makeMixedProblem(rng: Rng): Q {
  const a = rng.int(1, 9);
  const b = rng.int(1, 9);
  const sum = a + b;
  const c = rng.int(1, Math.max(1, sum - 1));
  const answer = sum - c;
  return {
    kind: 'mixed',
    text: `${a} + ${b} − ${c} = ?`,
    frames: [],
    answer,
    choices: makeChoices(rng, answer, 1, 15),
  };
}

export function makeProblem(rng: Rng, lv: number): Q {
  if (lv <= 1) return makeComposeProblem(rng);
  if (lv === 2) return makeBreakProblem(rng);
  if (lv === 3) return makeCarryProblem(rng);
  if (lv === 4) return makeBorrowProblem(rng);
  return makeMixedProblem(rng);
}

const LEVEL_TIME = [80, 75, 70, 65, 60];
const BATTERY = 10;

function TenFrame({ filled }: { filled: number }) {
  const cells = Array.from({ length: 10 }, (_, i) => i < filled);
  return (
    <div className="inline-grid grid-cols-5 gap-1.5 bg-blue-50 rounded-2xl p-3">
      {cells.map((on, i) => (
        <div
          key={i}
          className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center text-lg transition-all duration-300 ${
            on
              ? 'bg-sky-700 text-white scale-100'
              : 'border-2 border-dashed border-gray-300 text-gray-500'
          }`}
        >
          {on ? '●' : ''}
        </div>
      ))}
    </div>
  );
}

// 十格阵魔法屋：凑十法（L1）/ 破十法（L2）/ 进位加法（L3）/ 退位减法（L4）/ 混合（L5）。
// GA 化升级：确定性种子（?seed= 可复跑）、魔法电池（每答耗电、答对回电、连击更省）、
// 一局留痕复盘（结算写「答对 x/y · 平均用时 · 最长连击」+ 最近五次成绩）。
export default function MakeTen({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(5, Math.max(1, level));
  const baseSeed = lv * 7919 + 1;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧必须确定性（SSR 一致性）：先用固定种子出题，挂载后再换成 URL 种子/时间种子。
  const [q, setQ] = useState<Q>(() => makeProblem(makeRng(baseSeed), lv));
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'make-ten', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(seedFromUrl() ?? Date.now() >>> 0);
    setQ(makeProblem(rngRef.current, lv));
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

  function pick(n: number) {
    if (done) return;
    const ok = n === q.answer;
    // 🚀 即时反馈：SFX (<50ms) + 触觉。try 包裹：jsdom 无 AudioContext 时静默。
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
    setQ(makeProblem(rngRef.current, lv));
  }

  const hint =
    lv === 1
      ? '凑十法：还差几个凑成 10？'
      : lv === 2
        ? '破十法：先拆出 10 再减'
        : lv === 3
          ? '进位加法：两个十格阵合起来'
          : lv === 4
            ? '退位减法：借一个十来减'
            : '混合运算：加加减减两步走';

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
      />
      <p className="text-base text-gray-500 mb-3">{hint}</p>
      {q.frames.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3 mb-5">
          {q.frames.map((f, i) => (
            <TenFrame key={i} filled={f} />
          ))}
        </div>
      )}
      <div className="text-4xl md:text-5xl font-black text-violet-900 mb-6 py-3">{q.text}</div>
      <div className="grid grid-cols-4 gap-3">
        {q.choices.map((c) => (
          <button
            key={c}
            onClick={() => pick(c)}
            className="py-4 rounded-2xl bg-gradient-to-r from-moko-yellow to-moko-gold text-white text-3xl font-black shadow hover:scale-105 active:scale-95 transition"
          >
            {c}
          </button>
        ))}
      </div>
      {ga.lowBattery && (
        <p className="mt-3 text-sm font-bold text-rose-600">🪫 电量用完了，本局结算</p>
      )}
    </div>
  );
}
