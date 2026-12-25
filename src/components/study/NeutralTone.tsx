'use client';

import { useState } from 'react';

import { NEUTRAL_TONE_WORDS } from '@/lib/study-data/yiketie';

import { speakZh, praise } from '@/lib/speak';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function NeutralToneModule() {
  const { record } = useModuleProgress('chinese', 'neutral-tone');
  const [idx, setIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [streak, setStreak] = useState(0);
  const item = NEUTRAL_TONE_WORDS[idx];

  useStreakStars(streak, record);

  function playWord() {
    speakZh(item.word);
  }

  function reveal() {
    if (showAnswer) return;
    praise();
    setShowAnswer(true);
    setStreak((s) => s + 1);
  }

  function next() {
    setIdx((i) => (i + 1) % NEUTRAL_TONE_WORDS.length);
    setShowAnswer(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#f6c56b] to-[#f2a66a] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">🎵✨</div>
        <h2 className="text-2xl font-black">轻声小课堂</h2>
        <p className="text-sm opacity-90 mt-1">甜甜萌可：有些字读起来轻轻的、短短的，就是轻声！</p>
      </div>

      <div className="rounded-3xl p-6 bg-white shadow-lg border-2 border-[#f6c56b]/30 text-center">
        <div className="text-5xl mb-3">{item.emoji}</div>
        <div className="text-lg font-bold text-[#6b5040] mb-4">这个词哪个字读轻声？</div>
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="rounded-2xl bg-[#f6c56b]/10 border-2 border-[#f6c56b]/30 px-6 py-4">
            <div className="text-4xl font-black text-[#8a4a1f]">{item.word[0]}</div>
            <div className="text-sm text-[#6b5040] mt-1">{item.normal[0]}</div>
          </div>
          <div className="rounded-2xl bg-[#f4a6b4]/10 border-2 border-dashed border-[#f4a6b4]/30 px-6 py-4">
            <div className="text-4xl font-black text-[#b0523a]">{item.word[1]}</div>
            <div className="text-sm text-[#6b5040] mt-1">
              {showAnswer ? item.light[1] : '? ? ?'}
            </div>
          </div>
        </div>
        <button
          onClick={playWord}
          className="px-6 py-3 rounded-full bg-gradient-to-r from-[#f6c56b] to-[#f2a66a] text-[#4a2c1c] font-black hover:scale-105 transition mb-3"
        >
          🔊 听读音
        </button>
        <button
          onClick={reveal}
          disabled={showAnswer}
          className={`px-6 py-3 rounded-full font-black transition ${
            showAnswer
              ? 'bg-[#f0e2d3] text-[#6b5040] cursor-not-allowed'
              : 'bg-gradient-to-r from-[#b99ad6] to-[#b196d8] text-[#4a2c1c] hover:scale-105'
          }`}
        >
          {showAnswer ? '已显示' : '💡 显示答案'}
        </button>
        {showAnswer && (
          <div className="mt-4 rounded-xl p-4 bg-gradient-to-r from-[#5faf8b]/10 to-[#84c9a9]/10 border-2 border-dashed border-[#5faf8b]/30">
            <div className="text-sm text-[#6b5040]">{item.tip}</div>
          </div>
        )}
        <button
          onClick={next}
          className="mt-4 px-8 py-3 rounded-full bg-gradient-to-r from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] font-black shadow hover:scale-105 transition"
        >
          下一个词 →
        </button>
        <div className="mt-3 text-xs text-[#6b5040]">
          已学会 <span className="font-bold text-[#2f6b55]">{streak}</span> /{' '}
          {NEUTRAL_TONE_WORDS.length} 个 · 进度 {idx + 1}/{NEUTRAL_TONE_WORDS.length}
        </div>
      </div>
    </div>
  );
}
