'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { feedbackKey, makeRng, seedFromUrl, RunStats, pushRecentResult } from '@/lib/ga-engine';
import { useUpdateEffect } from '@/lib/use-mount-effect';

// ---------------------------------------------------------------------------
// 识字配对 · GA 升级版（参考 HKUDS/Game-Anything 的规则设计）
//
//  1. 即时反馈升级：答对→卡片弹跳 + 音效 + 「+1」飘分；答错→卡片摇头 +
//     震动 + 正确答案闪烁提示（GA「每个选择立即影响结果」）。
//  2. 确定性出题：种子随机（?seed= 复现同一局），字库打乱顺序可复现。
//  3. 一局留痕：RunStats 复盘摘要（答对 x/y · 平均用时 · 最长连击）。
// ---------------------------------------------------------------------------

const ROUNDS = [
  { char: '大', options: ['大象', '小草', '太阳', '小河'], answer: '大象' },
  { char: '小', options: ['小猫', '大山', '天空', '森林'], answer: '小猫' },
  { char: '日', options: ['月亮', '太阳', '星星', '云朵'], answer: '太阳' },
  { char: '月', options: ['太阳', '月亮', '苹果', '花朵'], answer: '月亮' },
  { char: '水', options: ['火焰', '水滴', '石头', '土壤'], answer: '水滴' },
  { char: '木', options: ['树木', '汽车', '房屋', '书本'], answer: '树木' },
  { char: '口', options: ['嘴巴', '耳朵', '眼睛', '鼻子'], answer: '嘴巴' },
  { char: '手', options: ['手掌', '脚丫', '头发', '肚子'], answer: '手掌' },
  { char: '火', options: ['火苗', '冰块', '雨水', '沙土'], answer: '火苗' },
  { char: '山', options: ['高山', '小河', '云朵', '星星'], answer: '高山' },
  { char: '人', options: ['小人', '大树', '月亮', '花朵'], answer: '小人' },
  { char: '门', options: ['大门', '窗户', '书本', '苹果'], answer: '大门' },
] as const;

const COUNT: Record<number, number> = { 1: 6, 2: 8, 3: 10 };
const TIME: Record<number, number> = { 1: 90, 2: 75, 3: 60 };

export default function CharacterMatch({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const count = COUNT[lv];

  // 种子：?seed= 复现同一局；否则挂载后随机（首帧确定性，避免 hydration 错误）
  const [order, setOrder] = useState(() => ROUNDS.slice(0, count));
  const [seed, setSeed] = useState<number | null>(null);
  useUpdateEffect(() => {
    const s = seedFromUrl() ?? (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    setSeed(s);
    const rng = makeRng(s);
    setOrder(rng.shuffle([...ROUNDS]).slice(0, count));
  }, [count]);

  const statsRef = useRef(new RunStats());
  const finishedRef = useRef(false);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [time, setTime] = useState(TIME[lv]);
  const [done, setDone] = useState(false);
  /** 即时反馈：{ ok, key, picked } 驱动动画与正确答案提示 */
  const [feedback, setFeedback] = useState<{ ok: boolean; key: number; picked: string } | null>(
    null
  );
  const current = order[index];

  const finish = useCallback(
    (c: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDone(true);
      try {
        console.info('[识字配对] ' + statsRef.current.summary());
      } catch {}
      const finalScore = c * 15 + Math.max(0, time);
      pushRecentResult('character-match', finalScore);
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

  function choose(opt: string) {
    if (done) return;
    const ok = opt === current.answer;
    statsRef.current.mark(index + 1, ok, ok ? 1 : 0);
    const nextCorrect = ok ? correct + 1 : correct;
    setCorrect(nextCorrect);
    setFeedback({ ok, key: feedbackKey(), picked: opt });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (index + 1 >= order.length) {
      finish(nextCorrect);
    } else {
      // 答错时停 700ms 让孩子看清正确答案，再进下一题
      setTimeout(() => setIndex((i) => i + 1), ok ? 250 : 700);
    }
  }

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <div className="flex justify-between mb-4">
        <span className="font-bold text-violet-900">⏱️ {time}s</span>
        <span className="font-bold text-rose-600">
          {index + 1}/{order.length}
        </span>
      </div>

      {/* 大字：答对弹跳、答错摇头 */}
      <div
        key={feedback?.key ?? 'char'}
        className={`text-8xl font-black text-rose-600 mb-2 drop-shadow ${
          feedback?.ok ? 'animate-[mokoBounce_0.5s_ease]' : ''
        } ${feedback && !feedback.ok ? 'animate-[mokoShake_0.4s_ease-in-out]' : ''}
        }`}
      >
        {current.char}
      </div>
      <p className="text-gray-500 mb-6">
        {feedback && !feedback.ok
          ? `再看一眼～「${current.char}」代表的是「${current.answer}」`
          : '这个字代表什么？'}
      </p>

      <div className="grid grid-cols-2 gap-4">
        {current.options.map((opt) => {
          const picked = feedback?.picked === opt;
          const isAnswer = feedback && opt === current.answer;
          let cls =
            'py-4 rounded-2xl bg-gradient-to-r from-moko-blue to-moko-cyan text-white text-xl font-extrabold shadow hover:scale-105 active:scale-95 transition';
          if (picked && feedback?.ok) cls += ' ring-4 ring-green-300 scale-105';
          if (picked && feedback && !feedback.ok) cls += ' ring-4 ring-red-300 opacity-70';
          if (isAnswer && feedback && !feedback.ok) cls += ' ring-4 ring-green-300';
          return (
            <button key={opt} onClick={() => choose(opt)} className={cls}>
              {opt}
            </button>
          );
        })}
      </div>

      {/* 答对飘分 */}
      {feedback?.ok && (
        <div className="mt-4 text-2xl font-black text-emerald-500 animate-bounce">+1 ✨</div>
      )}
    </div>
  );
}
