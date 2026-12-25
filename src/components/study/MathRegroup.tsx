'use client';

import { useState } from 'react';
import { speakZh } from '@/lib/speak';
import { useMistakeLogger } from '@/lib/mistake-logger';
import type { MathQuestion } from '@/lib/study-data';
import { useUpdateEffect } from '@/lib/use-mount-effect';

/* ============================================================
 * 退位减法（20 以内，个位不够减，需要借位）
 * ========================================================= */
export function genBorrow(): MathQuestion[] {
  const qs: MathQuestion[] = [];
  // ⚠️ 必须按题去重。满足「11~18 减 1~9 且真退位」的组合只有 36 种，
  // 从 36 种里可重复地抽 10 题，约 **71%** 的回合会出现同一道题出现两次
  // （算出 P(至少一次重复) ≈ 1 - exp(-45/36) ≈ 0.71）。孩子一轮里会做到重复题。
  const seen = new Set<string>();
  let guard = 0;
  while (qs.length < 10 && guard++ < 500) {
    const a = Math.floor(Math.random() * 8) + 11; // 11 ~ 18
    const b = Math.floor(Math.random() * 9) + 1; // 1 ~ 9
    if (b < a && a % 10 < b) {
      // 个位不够减 → 退位
      const key = a + '-' + b;
      if (seen.has(key)) continue;
      seen.add(key);
      qs.push({ a, b, op: '-' });
    }
  }
  return qs;
}

export function BorrowModule() {
  const [qs, setQs] = useState<MathQuestion[]>(() => genBorrow());
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [streak, setStreak] = useState({ right: 0, wrong: 0 });
  const q = qs[idx];
  const logM = useMistakeLogger();

  useUpdateEffect(() => {
    setInput('');
    setResult('idle');
  }, [idx]);

  function check() {
    const ans = q.a - q.b;
    const ok = Number(input) === ans;
    setResult(ok ? 'right' : 'wrong');
    speakZh(ok ? '正确！' : `不对哦，${q.a} 减 ${q.b} 等于 ${ans}，个位不够减要向十位借 1`);
    if (ok) {
      const nr = streak.right + 1;
      setStreak({ right: nr, wrong: 0 });
      setTimeout(() => {
        if (nr >= 5) {
          setQs(genBorrow());
          setIdx(0);
        } else {
          setIdx((i) => (i + 1) % qs.length);
        }
      }, 1300);
    } else {
      setStreak({ right: 0, wrong: streak.wrong + 1 });
      logM({
        subject: '数学',
        kind: '退位减法',
        prompt: `${q.a} - ${q.b} = ?`,
        answer: String(ans),
        wrong: input || '',
      });
    }
  }

  return (
    <div className="rounded-2xl p-5 bg-gradient-to-br from-[#ee8f8a] to-[#f9c9d2] text-[#4a2c1c] shadow-lg">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-bold bg-white/25 rounded-full px-3 py-1">
          退位减法 · 借一当十
        </span>
        <span className="text-xs opacity-90">连对 {streak.right} · 越练越熟</span>
      </div>
      <div className="text-center text-5xl font-black mb-4">
        {q.a} − {q.b} = ?
      </div>
      <div className="flex gap-2 justify-center">
        <input
          type="number"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && check()}
          className="w-24 text-center text-3xl font-black text-[#5b4032] rounded-xl py-2"
          placeholder="?"
        />
        <button
          onClick={check}
          className="px-6 py-2 rounded-xl bg-white text-[#b0523a] font-black text-xl shadow active:scale-95 transition"
        >
          提交
        </button>
      </div>
      {result !== 'idle' && (
        <p
          className={`text-center mt-3 font-bold ${result === 'right' ? 'text-[#2f6b55]' : 'text-[#9a5a28]'}`}
        >
          {result === 'right' ? '🎉 答对啦！' : '💡 个位不够减，向十位借 1'}
        </p>
      )}
    </div>
  );
}

/* ============================================================
 * 看图列式（看 emoji 场景，列出算式并算出结果）
 * ========================================================= */
const PIC_POOL = ['🍎', '🐟', '⭐', '🌸', '🚗', '🍓', '🐰', '🍪', '🦋', '🍊'];

interface PicQ {
  emoji: string;
  a: number;
  b: number;
}

function genPic(): PicQ {
  const emoji = PIC_POOL[Math.floor(Math.random() * PIC_POOL.length)];
  const a = Math.floor(Math.random() * 5) + 1; // 1 ~ 5
  const b = Math.floor(Math.random() * 5) + 1; // 1 ~ 5
  return { emoji, a, b };
}

export function PictureEquationModule() {
  const [q, setQ] = useState<PicQ>(() => genPic());
  const [input, setInput] = useState('');
  const [result, setResult] = useState<'idle' | 'right' | 'wrong'>('idle');
  const logM = useMistakeLogger();

  function check() {
    const ans = q.a + q.b;
    const ok = Number(input) === ans;
    setResult(ok ? 'right' : 'wrong');
    speakZh(ok ? '你真棒！' : `再看图数一数，${q.a} 加 ${q.b} 等于 ${ans}`);
    if (ok) {
      setTimeout(() => {
        setResult('idle');
        setInput('');
        setQ(genPic());
      }, 1300);
    } else {
      logM({
        subject: '数学',
        kind: '看图列式',
        prompt: `${q.a} + ${q.b} = ?`,
        answer: String(ans),
        wrong: input || '',
      });
    }
  }

  return (
    <div className="rounded-2xl p-5 bg-white shadow-lg border-2 border-[#7fb5de]/20">
      <div className="text-sm font-bold text-[#2f6b8a] mb-3 text-center">
        🖼️ 看图列式：把两堆合起来，一共几个？
      </div>
      <div className="flex items-center justify-center gap-4 text-4xl mb-4 flex-wrap">
        <div className="text-center">
          <div>{q.emoji.repeat(q.a)}</div>
          <div className="text-xl font-black text-[#2f6b8a] mt-1">{q.a}</div>
        </div>
        <div className="text-3xl text-[#6b5040]">+</div>
        <div className="text-center">
          <div>{q.emoji.repeat(q.b)}</div>
          <div className="text-xl font-black text-[#2f6b8a] mt-1">{q.b}</div>
        </div>
        <div className="text-3xl text-[#6b5040]">=</div>
        <input
          type="number"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && check()}
          className="w-20 text-center text-3xl font-black text-[#5b4032] rounded-xl py-2 border-2 border-[#7fb5de]/30"
          placeholder="?"
        />
      </div>
      <div className="flex justify-center">
        <button
          onClick={check}
          className="px-6 py-2 rounded-xl bg-[#2f6b8a] text-white font-black text-xl shadow active:scale-95 transition"
        >
          算一算
        </button>
      </div>
      {result !== 'idle' && (
        <p
          className={`text-center mt-3 font-bold ${result === 'right' ? 'text-[#2f7b62]' : 'text-red-500'}`}
        >
          {result === 'right' ? '🎉 太棒了！' : '💡 再数数看'}
        </p>
      )}
    </div>
  );
}
