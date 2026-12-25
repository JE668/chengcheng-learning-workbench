'use client';

import { useState } from 'react';

import { TEXTBOOK_TEXTS, TEXT_COMPREHENSION_QS } from '@/lib/study-data/texts';

import { speakZh, praise } from '@/lib/speak';
import { useModuleProgress } from '@/lib/module-progress';
import { useStreakStars } from '@/lib/use-streak-stars';

export function TextComprehensionModule() {
  const { record } = useModuleProgress('chinese', 'text-comprehension');
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [showExplain, setShowExplain] = useState(false);
  const q = TEXT_COMPREHENSION_QS[idx];
  const text = TEXTBOOK_TEXTS.find((t) => t.title === q.textRef);

  useStreakStars(streak, record);

  function readPoem() {
    if (text) {
      speakZh(text.lines.join(''));
    }
  }

  function select(i: number) {
    if (selected !== null) return;
    setSelected(i);
    if (i === q.answer) {
      praise();
      setStreak((s) => s + 1);
    }
    setShowExplain(true);
  }

  function next() {
    setIdx((i) => (i + 1) % TEXT_COMPREHENSION_QS.length);
    setSelected(null);
    setShowExplain(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#b196d8] to-[#b99ad6] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">📖✨</div>
        <h2 className="text-2xl font-black">课文理解</h2>
        <p className="text-sm opacity-90 mt-1">爱心萌可：读读这首诗，回答小问题！</p>
      </div>

      {text && (
        <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-[#b196d8]/30">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-3xl">{text.emoji}</span>
            <h3 className="text-lg font-black text-[#5b4032]">《{text.title}》</h3>
            <span className="text-sm text-[#6b5040]">— {text.author}</span>
          </div>
          <div className="text-center text-lg font-bold text-[#5b4032] space-y-1 mb-3">
            {text.lines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <button
            onClick={readPoem}
            className="px-6 py-2 rounded-full bg-gradient-to-r from-[#b196d8] to-[#b99ad6] text-[#4a2c1c] font-bold text-sm hover:scale-105 transition"
          >
            🔊 朗读全诗
          </button>
        </div>
      )}

      <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-[#7fc9c0]/30">
        <div className="text-3xl mb-2">{q.emoji}</div>
        <div className="text-base font-bold text-[#5b4032] mb-4">{q.question}</div>
        <div className="space-y-2">
          {q.options.map((opt, i) => {
            const isCorrect = i === q.answer;
            const isSelected = selected === i;
            return (
              <button
                key={i}
                onClick={() => select(i)}
                disabled={selected !== null}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold transition ${
                  selected === null
                    ? 'bg-[#7fc9c0]/5 hover:bg-[#7fc9c0]/15 border border-[#7fc9c0]/20'
                    : isCorrect
                      ? 'bg-[#5faf8b] text-[#4a2c1c] border border-[#5faf8b]'
                      : isSelected
                        ? 'bg-[#b0523a] text-white border border-[#ee8f8a]'
                        : 'bg-[#fdf3e7] border border-[#f0dcc8] opacity-50'
                }`}
              >
                <span className="mr-2">{String.fromCharCode(65 + i)}.</span>
                {opt}
              </button>
            );
          })}
        </div>
        {showExplain && (
          <div className="mt-3 rounded-xl p-3 bg-gradient-to-r from-[#f6c56b]/10 to-[#f2a66a]/10 border border-[#f6c56b]/30 text-sm">
            <span className="font-bold">💡 </span>
            <span className="text-[#6b5040]">{q.explain}</span>
          </div>
        )}
        <button
          onClick={next}
          className="mt-4 w-full px-6 py-3 rounded-full bg-gradient-to-r from-[#7fc9c0] to-[#7fb5de] text-[#4a2c1c] font-black hover:scale-105 transition"
        >
          下一题 →
        </button>
        <div className="mt-2 text-xs text-[#6b5040] text-center">
          连对 <span className="font-bold text-[#2f6b55]">{streak}</span> 题 · 进度 {idx + 1}/
          {TEXT_COMPREHENSION_QS.length}
        </div>
      </div>
    </div>
  );
}
