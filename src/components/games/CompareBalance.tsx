'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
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
// 大小比较天平 · GA 升级版（参考 HKUDS/Game-Anything 的规则设计）
//
//  1. 真天平：两侧宝石堆成塔，天平梁按差值实时倾斜（CSS transform），
//     孩子「看见」谁重——比较从抽象符号变成看得见的重量。
//  2. 确定性出题：种子随机（?seed= 复现同一局）。
//  3. 即时反馈：答对天平弹跳 + 音效；答错天平摇头 + 震动。
//  4. 一局留痕：RunStats 复盘摘要。
// ---------------------------------------------------------------------------

interface Round {
  a: number;
  b: number;
  answer: '>' | '<' | '=';
  choices: ('>' | '<' | '=')[];
}

/** 种子出题：a/b 在档位范围内，答案必是三者之一。 */
export function makeRound(rng: ReturnType<typeof makeRng>, lv: number): Round {
  const range = [20, 50, 100][Math.min(2, Math.max(0, lv - 1))];
  const a = rng.int(1, range);
  const b = rng.int(1, range);
  const answer: '>' | '<' | '=' = a > b ? '>' : a < b ? '<' : '=';
  return { a, b, answer, choices: rng.shuffle(['>', '<', '=']) };
}

/** 天平倾角（度）：差值越大越斜，封顶 18°。纯函数，可单测。 */
export function tiltDeg(a: number, b: number): number {
  const diff = a - b;
  const span = Math.max(a, b, 1);
  const t = Math.max(-1, Math.min(1, diff / span));
  return Math.round(t * 18);
}

const TOTAL = 12;
const TIME: Record<number, number> = { 1: 60, 2: 50, 3: 45 };

/** 宝石堆：把数字拆成「十位塔 + 个位珠」的可视化（最多 10 颗珠）。 */
function GemStack({ n, color }: { n: number; color: string }) {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex flex-wrap justify-center gap-1 max-w-[120px]">
        {Array.from({ length: ones }).map((_, i) => (
          <span key={i} className={`w-5 h-5 rounded-full ${color} shadow`} />
        ))}
      </div>
      {tens > 0 && <div className="text-xs font-black text-gray-500">+{tens} 个十</div>}
    </div>
  );
}

export default function CompareBalance({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));

  const [seed, setSeed] = useState<number | null>(null);
  useMountEffect(() => {
    setSeed(seedFromUrl() ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  });

  const rngRef = useRef<ReturnType<typeof makeRng> | null>(null);
  const statsRef = useRef(new RunStats());
  const finishedRef = useRef(false);

  const [round, setRound] = useState<Round | null>(null);
  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [time, setTime] = useState(TIME[lv]);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; key: number } | null>(null);

  useEffect(() => {
    if (seed == null) return;
    rngRef.current = makeRng(seed);
    statsRef.current.reset();
    setRound(makeRound(rngRef.current, lv));
    setIdx(0);
    setCorrect(0);
    setTime(TIME[lv]);
    setDone(false);
    setFeedback(null);
    finishedRef.current = false;
  }, [seed, lv]);

  const finish = useCallback(
    (c: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDone(true);
      try {
        console.info('[大小比较天平] ' + statsRef.current.summary());
      } catch {}
      const finalScore = c * 12 + Math.max(0, time);
      pushRecentResult('compare-balance', finalScore);
      onFinish(finalScore);
    },
    [onFinish, time]
  );

  useEffect(() => {
    if (done || seed == null) return;
    const id = setInterval(() => setTime((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [done, seed]);

  useEffect(() => {
    if (time === 0 && !done && seed != null) finish(correct);
  }, [time, done, correct, finish, seed]);

  function pick(sym: '>' | '<' | '=') {
    if (done || !round) return;
    const ok = sym === round.answer;
    const { streak: nextStreak } = judgeAnswer({ ok: ok ? 'correct' : 'wrong', streak: 0 });
    void nextStreak;
    statsRef.current.mark(idx + 1, ok, ok ? 1 : 0);
    const nextCorrect = ok ? correct + 1 : correct;
    setCorrect(nextCorrect);
    setFeedback({ ok, key: feedbackKey() });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (idx + 1 >= TOTAL) {
      finish(nextCorrect);
    } else {
      setIdx(idx + 1);
      const rng = rngRef.current;
      if (rng) setRound(makeRound(rng, lv));
    }
  }

  if (!round) {
    return (
      <div className="bg-white rounded-3xl shadow-xl p-10 text-center text-gray-500 font-bold">
        正在准备题目…
      </div>
    );
  }

  const tilt = tiltDeg(round.a, round.b);
  const shaking = feedback && !feedback.ok;

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <div className="flex justify-between mb-4">
        <span className="font-bold text-violet-900">⏱️ {time}s</span>
        <span className="font-bold text-rose-600">
          {idx + 1}/{TOTAL} 对 {correct}
        </span>
      </div>

      {/* 天平：支柱 + 可倾斜的横梁 + 两端宝石 */}
      <div
        className={`relative mx-auto w-full max-w-md mb-6 ${shaking ? 'animate-[mokoShake_0.4s_ease-in-out]' : ''}`}
        key={feedback?.key ?? 'balance'}
      >
        <div className="flex items-end justify-center gap-2" style={{ minHeight: 150 }}>
          {/* 左盘 */}
          <div
            className="flex flex-col items-center"
            style={{ transform: `translateY(${-tilt * 1.2}px)`, transition: 'transform 0.4s ease' }}
          >
            <GemStack n={round.a} color="bg-pink-500" />
            <div className="w-24 h-3 rounded-full bg-pink-300 shadow mt-1" />
          </div>
          {/* 支柱与横梁 */}
          <div className="relative flex flex-col items-center" style={{ width: 120 }}>
            <div className="text-2xl mb-1">⚖️</div>
            <div
              className="w-28 h-2.5 rounded-full bg-gradient-to-r from-moko-purple to-moko-violet shadow"
              style={{ transform: `rotate(${tilt}deg)`, transition: 'transform 0.4s ease' }}
            />
            <div className="w-3 h-16 bg-gray-300 rounded-b" />
          </div>
          {/* 右盘 */}
          <div
            className="flex flex-col items-center"
            style={{ transform: `translateY(${tilt * 1.2}px)`, transition: 'transform 0.4s ease' }}
          >
            <GemStack n={round.b} color="bg-sky-600" />
            <div className="w-24 h-3 rounded-full bg-sky-300 shadow mt-1" />
          </div>
        </div>
        <div className="flex items-center justify-center gap-6 mt-2 text-4xl md:text-5xl font-black text-violet-900">
          <span>{round.a}</span>
          <span className="text-gray-400">?</span>
          <span>{round.b}</span>
        </div>
      </div>

      <div className="flex justify-center gap-4">
        {round.choices.map((c) => (
          <button
            key={c}
            onClick={() => pick(c)}
            className="w-24 h-24 text-4xl font-black rounded-2xl bg-gradient-to-br from-moko-purple to-moko-violet text-white shadow hover:scale-110 active:scale-95 transition"
          >
            {c}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-400 mt-3">看宝石堆哪边高，就选哪边大～</p>
    </div>
  );
}
