'use client';

import { useState } from 'react';

import { SIMILAR_CHARS } from '@/lib/study-data/yiketie';

import { speakZh, praise } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function SimilarCharModule() {
  const { record } = useModuleProgress('chinese', 'similar-char');
  const [idx, setIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [picked, setPicked] = useState<'a' | 'b' | null>(null);
  const [streak, setStreak] = useState(0);
  const g = SIMILAR_CHARS[idx];

  useStreakStars(streak, record);

  function next() {
    setIdx((i) => (i + 1) % SIMILAR_CHARS.length);
    setPicked(null);
    setShowHint(false);
  }

  function pick(side: 'a' | 'b') {
    if (picked) return;
    setPicked(side);
    const ok = side === 'a';
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (side === 'a') {
      speakZh(g.a);
      praise();
      setStreak((s) => s + 1);
    } else {
      speakZh(g.b);
      setStreak((s) => s + 1);
    }
    setTimeout(() => {
      setShowHint(true);
    }, 800);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">🔍✨</div>
        <h2 className="text-2xl font-black">形近字辨认</h2>
        <p className="text-sm opacity-90 mt-1">
          好奇萌可：这两个字长得像不像？点一点，听一听，辨一辨！
        </p>
      </div>

      <div className="rounded-3xl p-6 bg-white shadow-lg border-2 border-[#7fc9c0]/30 text-center">
        <div className="text-5xl mb-2">{g.emoji}</div>
        <div className="text-lg font-bold text-[#6b5040] mb-4">看看这一组：哪个是哪个？</div>
        <div className="flex items-center justify-center gap-8 mb-6">
          <button
            onClick={() => pick('a')}
            className={`rounded-2xl w-28 h-28 flex items-center justify-center text-5xl font-black transition active:scale-95 ${
              picked === 'a'
                ? 'bg-[#5faf8b] text-[#4a2c1c] ring-4 ring-[#5faf8b]/30'
                : 'bg-[#7fc9c0]/10 text-[#2f6b8a] hover:bg-[#7fc9c0]/20'
            }`}
          >
            {g.a}
          </button>
          <button
            onClick={() => pick('b')}
            className={`rounded-2xl w-28 h-28 flex items-center justify-center text-5xl font-black transition active:scale-95 ${
              picked === 'b'
                ? 'bg-[#b0523a] text-white ring-4 ring-[#ee8f8a]/30'
                : 'bg-[#f4a6b4]/10 text-[#b0523a] hover:bg-[#f4a6b4]/20'
            }`}
          >
            {g.b}
          </button>
        </div>
        {picked && (
          <div className="space-y-2 mb-4 text-left">
            <div className="rounded-xl p-3 bg-[#7fc9c0]/5 border border-[#7fc9c0]/20">
              <span className="font-bold text-[#2f6b8a]">「{g.a}」</span>：{g.aMean}
            </div>
            <div className="rounded-xl p-3 bg-[#f4a6b4]/5 border border-[#f4a6b4]/20">
              <span className="font-bold text-[#b0523a]">「{g.b}」</span>：{g.bMean}
            </div>
          </div>
        )}
        {showHint && (
          <div className="rounded-xl p-3 bg-gradient-to-r from-[#f6c56b] to-[#f2a66a] text-[#4a2c1c] text-sm font-bold">
            💡 {g.tip}
          </div>
        )}
        <button
          onClick={next}
          className="mt-4 px-8 py-3 rounded-full bg-gradient-to-r from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] font-black shadow hover:scale-105 transition"
        >
          下一组 →
        </button>
        <div className="mt-3 text-xs text-[#6b5040]">
          连对 <span className="font-bold text-[#2f6b55]">{streak}</span> 组 · 进度 {idx + 1}/
          {SIMILAR_CHARS.length}
        </div>
      </div>
    </div>
  );
}
