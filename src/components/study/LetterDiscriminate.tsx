'use client';

import { useState } from 'react';

import { LETTER_PAIRS } from '@/lib/study-data/yiketie';

import { speakZh, praise } from '@/lib/speak';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function LetterDiscriminateModule() {
  const { record } = useModuleProgress('chinese', 'letter-discriminate');
  const [idx, setIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [streak, setStreak] = useState(0);
  const pair = LETTER_PAIRS[idx];

  useStreakStars(streak, record);

  function playLetters() {
    speakZh(`${pair.a} ${pair.b}`);
  }

  function reveal() {
    if (showHint) return;
    praise();
    setShowHint(true);
    setStreak((s) => s + 1);
  }

  function next() {
    setIdx((i) => (i + 1) % LETTER_PAIRS.length);
    setShowHint(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#b99ad6] to-[#b196d8] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">🔍✨</div>
        <h2 className="text-2xl font-black">形近字母辨析</h2>
        <p className="text-sm opacity-90 mt-1">好奇萌可：这两个字母长得像不像？点一点，辨一辨！</p>
      </div>

      <div className="rounded-3xl p-6 bg-white shadow-lg border-2 border-[#b99ad6]/30 text-center">
        <div className="text-5xl mb-4">{pair.emoji}</div>
        <div className="flex items-center justify-center gap-8 mb-6">
          <div className="rounded-2xl bg-[#b99ad6]/5 border-2 border-[#b99ad6]/20 w-32 h-32 flex items-center justify-center">
            <span className="text-7xl font-black text-[#5b4032]">{pair.a}</span>
          </div>
          <div className="text-3xl text-[#6b5040]">vs</div>
          <div className="rounded-2xl bg-[#f4a6b4]/5 border-2 border-[#f4a6b4]/20 w-32 h-32 flex items-center justify-center">
            <span className="text-7xl font-black text-[#b0523a]">{pair.b}</span>
          </div>
        </div>

        <button
          onClick={playLetters}
          className="px-6 py-3 rounded-full bg-gradient-to-r from-[#b99ad6] to-[#b196d8] text-[#4a2c1c] font-black hover:scale-105 transition mb-4"
        >
          🔊 听读音
        </button>

        <button
          onClick={reveal}
          disabled={showHint}
          className={`px-6 py-3 rounded-full font-black transition ${
            showHint
              ? 'bg-[#f0e2d3] text-[#6b5040] cursor-not-allowed'
              : 'bg-gradient-to-r from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] hover:scale-105'
          }`}
        >
          {showHint ? '已显示' : '💡 显示辨别口诀'}
        </button>

        {showHint && (
          <div className="mt-4 space-y-2 text-left">
            <div className="rounded-xl p-3 bg-[#b99ad6]/5 border border-[#b99ad6]/20">
              <span className="font-bold text-[#5b4032]">「{pair.a}」</span>：{pair.aName}
            </div>
            <div className="rounded-xl p-3 bg-[#f4a6b4]/5 border border-[#f4a6b4]/20">
              <span className="font-bold text-[#b0523a]">「{pair.b}」</span>：{pair.bName}
            </div>
            <div className="rounded-xl p-3 bg-gradient-to-r from-[#f6c56b] to-[#f2a66a] text-[#4a2c1c] font-bold">
              💡 {pair.tip}
            </div>
          </div>
        )}

        <button
          onClick={next}
          className="mt-4 px-8 py-3 rounded-full bg-gradient-to-r from-[#b99ad6] to-[#b196d8] text-[#4a2c1c] font-black shadow hover:scale-105 transition"
        >
          下一组 →
        </button>
        <div className="mt-3 text-xs text-[#6b5040]">
          已辨别 <span className="font-bold text-[#2f6b55]">{streak}</span> / {LETTER_PAIRS.length}{' '}
          组 · 进度 {idx + 1}/{LETTER_PAIRS.length}
        </div>
      </div>
    </div>
  );
}
