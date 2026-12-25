'use client';

import { useState } from 'react';

import { PICTOGRAPHS } from '@/lib/study-data/yiketie';

import { speakZh, praise } from '@/lib/speak';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function PictographModule() {
  const { record } = useModuleProgress('chinese', 'pictograph');
  const [idx, setIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [streak, setStreak] = useState(0);
  const item = PICTOGRAPHS[idx];

  useStreakStars(streak, record);

  function playChar() {
    speakZh(item.char);
  }

  function reveal() {
    if (showHint) return;
    praise();
    speakZh(item.meaning);
    setShowHint(true);
    setStreak((s) => s + 1);
  }

  function next() {
    setIdx((i) => (i + 1) % PICTOGRAPHS.length);
    setShowHint(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#5faf8b] to-[#84c9a9] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">🎨✨</div>
        <h2 className="text-2xl font-black">象形字博物馆</h2>
        <p className="text-sm opacity-90 mt-1">
          好奇萌可：古人是怎样造字的？点一点，看古字变今字！
        </p>
      </div>

      <div className="rounded-3xl p-6 bg-white shadow-lg border-2 border-[#5faf8b]/30 text-center">
        <div className="flex items-center justify-center gap-6 mb-6">
          <div className="text-7xl font-black text-[#2f6b55] bg-[#5faf8b]/5 rounded-2xl w-32 h-32 flex items-center justify-center">
            {item.char}
          </div>
          <div className="text-4xl text-[#6b5040]">←</div>
          <div className="text-7xl">{item.emoji}</div>
        </div>
        <div className="text-sm text-[#6b5040] mb-2">这个字是什么意思？</div>
        <div className="flex gap-2 justify-center mb-4">
          <button
            onClick={playChar}
            className="px-6 py-3 rounded-full bg-gradient-to-r from-[#5faf8b] to-[#84c9a9] text-[#4a2c1c] font-black hover:scale-105 transition"
          >
            🔊 听读音
          </button>
          <button
            onClick={reveal}
            disabled={showHint}
            className={`px-6 py-3 rounded-full font-black transition ${
              showHint
                ? 'bg-[#f0e2d3] text-[#6b5040] cursor-not-allowed'
                : 'bg-gradient-to-r from-[#b99ad6] to-[#b196d8] text-[#4a2c1c] hover:scale-105'
            }`}
          >
            {showHint ? '已显示' : '💡 显示答案'}
          </button>
        </div>
        {showHint && (
          <div className="rounded-xl p-4 bg-gradient-to-r from-[#5faf8b]/10 to-[#84c9a9]/10 border-2 border-dashed border-[#5faf8b]/30">
            <div className="text-lg font-bold text-[#2f6b55] mb-2">
              「{item.meaning}」{item.py}
            </div>
            <div className="text-sm text-[#6b5040]">{item.hint}</div>
          </div>
        )}
        <button
          onClick={next}
          className="mt-4 px-8 py-3 rounded-full bg-gradient-to-r from-[#5faf8b] to-[#84c9a9] text-[#4a2c1c] font-black shadow hover:scale-105 transition"
        >
          下一个象形字 →
        </button>
        <div className="mt-3 text-xs text-[#6b5040]">
          已探索 <span className="font-bold text-[#2f6b55]">{streak}</span> / {PICTOGRAPHS.length}{' '}
          个字 · 进度 {idx + 1}/{PICTOGRAPHS.length}
        </div>
      </div>
    </div>
  );
}
