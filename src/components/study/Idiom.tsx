'use client';

import { useState } from 'react';

import { IDIOMS } from '@/lib/study-data/yiketie';

import { speakZh, praise } from '@/lib/speak';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function IdiomModule() {
  const { record } = useModuleProgress('chinese', 'idiom');
  const [idx, setIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [streak, setStreak] = useState(0);
  const item = IDIOMS[idx];

  useStreakStars(streak, record);

  const chars = item.idiom.split('');

  function playIdiom() {
    speakZh(item.idiom);
  }

  function reveal() {
    if (showAnswer) return;
    praise();
    setShowAnswer(true);
    setStreak((s) => s + 1);
  }

  function next() {
    setIdx((i) => (i + 1) % IDIOMS.length);
    setShowAnswer(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#ee8f8a] to-[#f4a6b4] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">📚✨</div>
        <h2 className="text-2xl font-black">成语填空</h2>
        <p className="text-sm opacity-90 mt-1">爱心萌可：成语里少了一个字，你能补上吗？</p>
      </div>

      <div className="rounded-3xl p-6 bg-white shadow-lg border-2 border-[#ee8f8a]/30 text-center">
        <div className="text-5xl mb-4">{item.emoji}</div>
        <div className="flex items-center justify-center gap-2 mb-6">
          {chars.map((c, i) => (
            <div
              key={i}
              className={`rounded-xl font-black flex items-center justify-center transition ${
                i === item.position
                  ? showAnswer
                    ? 'w-16 h-16 bg-[#5faf8b] text-[#4a2c1c] text-3xl ring-4 ring-[#5faf8b]/30'
                    : 'w-16 h-16 bg-[#f6c56b]/20 border-2 border-dashed border-[#f6c56b] text-3xl text-[#8a4a1f]'
                  : 'w-16 h-16 bg-[#ee8f8a]/5 text-[#b0523a] text-3xl'
              }`}
            >
              {i === item.position && !showAnswer ? '?' : c}
            </div>
          ))}
        </div>
        <button
          onClick={playIdiom}
          className="px-6 py-3 rounded-full bg-gradient-to-r from-[#ee8f8a] to-[#f4a6b4] text-[#4a2c1c] font-black hover:scale-105 transition mb-3"
        >
          🔊 听成语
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
          <div className="mt-4 rounded-xl p-4 bg-gradient-to-r from-[#5faf8b]/10 to-[#84c9a9]/10 border-2 border-dashed border-[#5faf8b]/30 text-left">
            <div className="text-lg font-bold text-[#2f6b55] mb-2">
              「{item.idiom}」缺的是「{item.blank}」
            </div>
            <div className="text-sm text-[#6b5040] mb-2">{item.meaning}</div>
            <div className="text-xs text-[#6b5040]">例：{item.example}</div>
          </div>
        )}
        <button
          onClick={next}
          className="mt-4 px-8 py-3 rounded-full bg-gradient-to-r from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] font-black shadow hover:scale-105 transition"
        >
          下一个成语 →
        </button>
        <div className="mt-3 text-xs text-[#6b5040]">
          已补全 <span className="font-bold text-[#2f6b55]">{streak}</span> / {IDIOMS.length} 个 ·
          进度 {idx + 1}/{IDIOMS.length}
        </div>
      </div>
    </div>
  );
}
