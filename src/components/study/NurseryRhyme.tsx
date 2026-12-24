'use client';

import { useState } from 'react';

import { NURSERY_RHYMES } from '@/lib/study-data/chinese-fun';

import { useModuleProgress } from '@/lib/module-progress';
import { speakZh, praise } from '@/lib/speak';
import { useMistakeLogger } from '@/lib/mistake-logger';

/**
 * 唱唱萌可的儿歌乐园（语文模块）
 * 对应人教版一上「和大人一起读」：跟读儿歌 → 理解小问答 → 萌可小提示。
 * 唱唱萌可带读，欢欢萌可伴舞，答对得星。
 */
export function NurseryRhymeModule() {
  const { record } = useModuleProgress('chinese', 'nursery-rhymes');
  const logM = useMistakeLogger();
  const [idx, setIdx] = useState(0);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [quizMode, setQuizMode] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [rightCount, setRightCount] = useState(0);

  const rhyme = NURSERY_RHYMES[idx];

  function readLine(lineIdx: number) {
    setActiveLine(lineIdx);
    speakZh(rhyme.lines[lineIdx].replace(/[「」""]/g, ''), 0.85);
    setTimeout(() => setActiveLine((a) => (a === lineIdx ? null : a)), 1800);
  }

  /** 跟读整首：逐行朗读 */
  function readAll() {
    let delay = 0;
    rhyme.lines.forEach((line, i) => {
      setTimeout(() => {
        setActiveLine(i);
        speakZh(line.replace(/[「」""]/g, ''), 0.85);
        setTimeout(() => setActiveLine((a) => (a === i ? null : a)), 1700);
      }, delay);
      delay += 2200;
    });
  }

  function pickAnswer(opt: string) {
    if (picked) return;
    setPicked(opt);
    if (opt === rhyme.answer) {
      praise();
      setRightCount((c) => c + 1);
      record(Math.min(3, 1 + rightCount), { correct: rightCount + 1, total: 3 });
    } else {
      speakZh('再想一想哦，唱唱萌可相信你！', 0.85);
      logM({
        subject: '语文',
        kind: '儿歌',
        prompt: rhyme.question,
        answer: rhyme.answer,
        wrong: opt,
      });
    }
  }

  function next() {
    setQuizMode(false);
    setPicked(null);
    setIdx((i) => (i + 1) % NURSERY_RHYMES.length);
  }

  function prev() {
    setQuizMode(false);
    setPicked(null);
    setIdx((i) => (i - 1 + NURSERY_RHYMES.length) % NURSERY_RHYMES.length);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-moko-yellow to-moko-pink text-white shadow-lg text-center">
        <div className="text-4xl mb-1">🎵😄</div>
        <h2 className="text-2xl font-black">唱唱萌可的儿歌乐园</h2>
        <p className="text-sm opacity-90 mt-1">
          唱唱萌可：啦啦啦，唱给世界听！点一点，跟我一起念儿歌吧！ 欢欢萌可：笑一个嘛，嘿嘿！
        </p>
      </div>

      {/* 儿歌卡片 */}
      <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-moko-yellow/40">
        <div className="text-center mb-3">
          <div className="text-4xl">{rhyme.emoji}</div>
          <h3 className="text-xl font-black text-[#b0523a] mt-1">《{rhyme.title}》</h3>
          <p className="text-xs text-[#6b5040]">
            第 {idx + 1} 首 · 共 {NURSERY_RHYMES.length} 首
          </p>
          <button
            onClick={readAll}
            className="mt-2 px-4 py-1.5 rounded-full bg-moko-yellow text-amber-950 font-bold text-sm shadow active:scale-95 transition"
          >
            🎤 唱给我听
          </button>
        </div>

        <div className="rounded-2xl bg-moko-yellow/10 border-2 border-moko-yellow/30 p-4 space-y-2">
          {rhyme.lines.map((line, i) => (
            <button
              key={i}
              onClick={() => readLine(i)}
              className={`w-full text-left px-3 py-2 rounded-xl transition font-medium ${
                activeLine === i
                  ? 'bg-moko-yellow text-amber-950 shadow scale-[1.01]'
                  : 'bg-white text-[#5b4032] hover:bg-moko-yellow/20'
              }`}
            >
              {line}
            </button>
          ))}
        </div>
      </div>

      {/* 理解小问答 */}
      {!quizMode ? (
        <button
          onClick={() => setQuizMode(true)}
          className="w-full py-3 rounded-2xl bg-[#b0523a] text-white font-black shadow-lg active:scale-[0.98] transition text-lg"
        >
          🧠 读完了？答个小问题！
        </button>
      ) : (
        <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-moko-pink/30">
          <p className="font-black text-[#b0523a] mb-1">欢欢萌可的小问题：</p>
          <p className="text-[#5b4032] font-bold mb-3">{rhyme.question}</p>
          <div className="grid gap-2">
            {rhyme.options.map((opt) => {
              const isAnswer = opt === rhyme.answer;
              const state = picked
                ? isAnswer
                  ? 'bg-[#d9efe3] border-[#9ed1bb] text-[#2f6b55]'
                  : opt === picked
                    ? 'bg-red-100 border-red-300 text-red-500'
                    : 'bg-[#fdf3e7] border-[#f0dcc8] text-[#6b5040]'
                : 'bg-white border-moko-pink/40 hover:bg-moko-pink/5';
              return (
                <button
                  key={opt}
                  disabled={!!picked}
                  onClick={() => pickAnswer(opt)}
                  className={`px-4 py-2.5 rounded-xl border-2 font-bold text-left transition ${state}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {picked && (
            <div className="mt-4 rounded-2xl bg-moko-yellow/15 p-3 text-sm">
              <p className="font-bold text-[#b0523a] mb-1">💡 唱唱萌可的小提示：</p>
              <p className="text-[#6b5040]">{rhyme.tip}</p>
            </div>
          )}
        </div>
      )}

      {/* 切换按钮 */}
      <div className="flex justify-center gap-3">
        <button
          onClick={prev}
          className="px-5 py-2 rounded-full bg-[#f6e7d6] text-[#6b5040] font-bold text-sm active:scale-95 transition"
        >
          ⬅️ 上一首
        </button>
        <button
          onClick={next}
          className="px-5 py-2 rounded-full bg-[#b0523a] text-white font-bold text-sm active:scale-95 transition"
        >
          下一首 ➡️
        </button>
      </div>
    </div>
  );
}
