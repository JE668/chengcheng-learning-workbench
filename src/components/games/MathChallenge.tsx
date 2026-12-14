'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong, sfxStar } from '@/lib/sfx';
import {
  feedbackKey,
  makeRng,
  seedFromUrl,
  judgeAnswer,
  RunStats,
  pushRecentResult,
} from '@/lib/ga-engine';
import { useMountEffect } from '@/lib/use-mount-effect';

// ---------------------------------------------------------------------------
// 计算挑战 · GA 升级版（参考 HKUDS/Game-Anything 的规则设计）
//
// 与旧版「限时选择题」的区别——把知识嵌进规则，而不是被动答题：
//
//  1. 魔法电池：每答一题消耗 1 格电，答对回 0.6 格、连击 >=3 再回 0.4 格。
//     电用完结算——孩子要自己权衡「求稳还是求快」，这正是 GA「每个选择
//     影响结果」的做法（参考 Big-O Warehouse 的电池机制）。
//  2. 确定性出题：mulberry32 种子随机（?seed= 可复现同一局），
//     干扰项围绕正确答案生成（±1/±2/进错位），更像真实口算错误。
//  3. 即时反馈：答对音效 + 连击火焰徽章，答错屏幕震动，
//     与 MakeTen 的 B3 即时反馈口径一致。
//  4. 一局留痕：RunStats 记录每题对错与用时，结算时输出复盘摘要。
// ---------------------------------------------------------------------------

interface Problem {
  text: string;
  answer: number;
  choices: number[];
}

/** 用种子 RNG 出题：范围/运算随档位变化，干扰项贴近正确答案。 */
export function makeProblem(rng: ReturnType<typeof makeRng>, lv: number): Problem {
  const range = [10, 20, 50][Math.min(2, Math.max(0, lv - 1))];
  const ops = lv >= 2 ? ['+', '-'] : ['+'];
  const op = rng.pick(ops);
  let a = rng.int(1, range);
  let b = rng.int(1, range);
  if (op === '-') {
    if (a < b) [a, b] = [b, a];
  }
  const ans = op === '+' ? a + b : a - b;
  const text = `${a} ${op} ${b} = ?`;
  // 干扰项：正确答案 ±1/±2、十位进错位、随机数——贴近真实口算错误
  const candidates = new Set<number>([ans]);
  const near = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
  for (const c of rng.shuffle(near)) {
    if (candidates.size >= 4) break;
    if (c >= 0 && c !== ans) candidates.add(c);
  }
  while (candidates.size < 4) {
    const d = rng.int(0, range * 2);
    if (d !== ans) candidates.add(d);
  }
  return { text, answer: ans, choices: rng.shuffle([...candidates]) };
}

/** 电量上限随档位变化（纯函数，可单测）。 */
export function maxBatteryFor(lv: number): number {
  return [10, 9, 8][Math.min(2, Math.max(0, lv - 1))];
}

export default function MathChallenge({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const maxBattery = maxBatteryFor(lv);

  // 种子：?seed= 可复现同一局；否则本局随机（挂载后生成，保证 SSR 一致）
  const [seed, setSeed] = useState<number | null>(null);
  useMountEffect(() => {
    setSeed(seedFromUrl() ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  });

  const rngRef = useRef<ReturnType<typeof makeRng> | null>(null);
  const statsRef = useRef(new RunStats());
  const finishedRef = useRef(false);

  const [prob, setProb] = useState<Problem | null>(null);
  const [battery, setBattery] = useState(maxBattery);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [qNo, setQNo] = useState(1);
  const [done, setDone] = useState(false);
  /** 即时反馈：{ ok, key } 驱动震动动画，一次一帧 */
  const [feedback, setFeedback] = useState<{ ok: boolean; key: number } | null>(null);

  // 种子就绪后开局：造第一题、重置电量与统计
  useEffect(() => {
    if (seed == null) return;
    rngRef.current = makeRng(seed);
    statsRef.current.reset();
    setProb(makeProblem(rngRef.current, lv));
    setBattery(maxBattery);
    setScore(0);
    setStreak(0);
    setQNo(1);
    setFeedback(null);
    setDone(false);
    finishedRef.current = false;
  }, [seed, lv, maxBattery]);

  function finish(finalScore: number) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setDone(true);
    // 复盘摘要：答对 x/y · 平均用时 · 最长连击（控制台可见，便于回看本局质量）
    try {
      console.info('[计算挑战] ' + statsRef.current.summary());
    } catch {}
    pushRecentResult('math-challenge', finalScore);
    onFinish(finalScore);
  }

  function pick(n: number) {
    if (done || !prob || battery <= 0) return;
    const ok = n === prob.answer;
    const { streak: nextStreak, scoreDelta } = judgeAnswer({
      ok: ok ? 'correct' : 'wrong',
      streak,
    });
    statsRef.current.mark(qNo, ok, nextStreak);

    // 电池结算：答对回 0.6，连击 >=3 再回 0.4；答错只耗 1（已扣）
    let nextBattery = battery - 1;
    if (ok) {
      nextBattery += 0.6;
      if (nextStreak >= 3) nextBattery += 0.4;
      nextBattery = Math.min(maxBattery, nextBattery);
    }
    setBattery(Math.max(0, nextBattery));
    setScore((s) => s + scoreDelta);
    setStreak(nextStreak);
    setFeedback({ ok, key: feedbackKey() });
    try {
      if (ok) {
        sfxCorrect();
        if (nextStreak >= 3) sfxStar();
      } else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}

    if (nextBattery <= 0) {
      finish(score + scoreDelta);
      return;
    }
    const rng = rngRef.current;
    if (rng) {
      setProb(makeProblem(rng, lv));
      setQNo((q) => q + 1);
    }
  }

  const batteryPct = useMemo(
    () => Math.max(0, Math.min(1, battery / maxBattery)),
    [battery, maxBattery]
  );

  if (!prob) {
    return (
      <div className="bg-white rounded-3xl shadow-xl p-10 text-center text-gray-500 font-bold">
        正在准备题目…
      </div>
    );
  }

  return (
    <div
      className={`bg-white rounded-3xl shadow-xl p-6 text-center ${
        feedback && !feedback.ok ? 'animate-[mokoShake_0.4s_ease-in-out]' : ''
      }`}
      key={feedback?.key ?? 'calc'}
    >
      {/* 电量条 + 分数/连击 */}
      <div className="flex items-center justify-between mb-2">
        <span className="font-bold text-violet-900">🔋 电量</span>
        <span className="font-bold text-rose-600">
          积分 {score} {streak >= 2 ? '🔥x' + streak : ''}
        </span>
      </div>
      <div
        className="h-4 rounded-full bg-gray-100 overflow-hidden mb-1"
        role="progressbar"
        aria-valuenow={Math.round(batteryPct * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="魔法电池电量"
      >
        <div
          className={`h-full rounded-full transition-all ${
            batteryPct > 0.5
              ? 'bg-gradient-to-r from-emerald-400 to-emerald-500'
              : batteryPct > 0.25
                ? 'bg-gradient-to-r from-moko-yellow to-moko-gold'
                : 'bg-gradient-to-r from-rose-400 to-rose-500'
          }`}
          style={{ width: `${batteryPct * 100}%` }}
        />
      </div>
      <p className="text-[11px] text-gray-400 mb-4">
        答对回电，连击 x3 回更多；电量用完结算。第 {qNo} 题
        {feedback && !feedback.ok ? ' · 没关系，下一题再来！' : ''}
      </p>

      {/* 题目 */}
      <div className="text-5xl md:text-6xl font-black text-sky-700 mb-8 py-6 bg-blue-50 rounded-2xl">
        {prob.text}
      </div>

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-4">
        {prob.choices.map((c) => (
          <button
            key={c}
            onClick={() => pick(c)}
            className="py-5 rounded-2xl bg-gradient-to-r from-moko-yellow to-moko-gold text-white text-3xl font-black shadow hover:scale-105 active:scale-95 transition"
          >
            {c}
          </button>
        ))}
      </div>

      {/* 连击火焰徽章 */}
      {streak >= 3 && (
        <div className="mt-4 inline-block bg-orange-100 text-orange-600 rounded-full px-4 py-1 text-sm font-black animate-bounce">
          🔥 连击 x{streak}！答对回电更多
        </div>
      )}
    </div>
  );
}
