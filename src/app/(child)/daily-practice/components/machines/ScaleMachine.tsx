'use client';

import { useMemo } from 'react';
import type { PracticeQuestion } from '@/lib/daily-practice';

interface ScaleMachineProps {
  question: PracticeQuestion;
  locked: boolean;
  onChoose: (optionIndex: number) => void;
}

/** 从比大小题干里抠出左右两个数：`3 __ 5（填 > < 或 =）`。 */
export function parsePan(prompt: string): { left: number; right: number } | null {
  const hit = prompt.match(/(-?\d+)\s*_+\s*(-?\d+)/);
  if (!hit) return null;
  const left = Number(hit[1]);
  const right = Number(hit[2]);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
  return { left, right };
}

function Pan({ count, label }: { count: number; label: string }) {
  const dots = Math.min(count, 12);
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex h-16 w-16 flex-wrap content-center items-center justify-center gap-0.5 rounded-b-[2rem] border-2 border-[#cbb6e4] bg-white/70 px-1">
        {Array.from({ length: dots }, (_, i) => (
          <span
            key={i}
            className="h-2 w-2 rounded-full bg-[#e8a94f] shadow-[0_1px_2px_rgba(120,80,30,0.3)]"
          />
        ))}
      </div>
      <span className="text-xs font-black tabular-nums text-[#6b4a1f]">{label}</span>
    </div>
  );
}

/**
 * 天平机关：两个秤盘先摆好宝石，秤梁按真实轻重歪着——孩子读倾斜方向，
 * 再把 > < = 砝码塞进秤梁中间的凹槽，塞错砝码会被弹回。
 */
export function ScaleMachine({ question, locked, onChoose }: ScaleMachineProps) {
  const pan = useMemo(() => parsePan(question.prompt), [question.prompt]);
  const tilt = pan ? (pan.left === pan.right ? 0 : pan.left > pan.right ? -9 : 9) : 0;

  return (
    <div
      data-testid="machine-scale"
      className="mt-3 rounded-2xl bg-gradient-to-b from-[#ebe0f7] to-[#dccbf0] p-3 ring-1 ring-[#cbb6e4]"
    >
      <div className="flex items-end justify-center gap-6">
        <Pan count={pan ? pan.left : 0} label={pan ? String(pan.left) : '?'} />
        <div className="flex flex-col items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-[#b79cc9]" />
          <div
            data-testid="scale-beam"
            style={{ transform: 'rotate(' + tilt + 'deg)' }}
            className="flex h-2 w-24 items-center justify-center rounded-full bg-gradient-to-r from-[#c9a8a0] via-[#f0d9c9] to-[#c9a8a0] transition-transform duration-500"
          />
          <div className="h-14 w-1.5 rounded-full bg-[#a98db8]" />
          <div className="h-2 w-16 rounded-full bg-[#b79cc9]" />
        </div>
        <Pan count={pan ? pan.right : 0} label={pan ? String(pan.right) : '?'} />
      </div>

      <p className="mt-2 text-center text-[11px] text-[#6b5040]">把符号砝码放进秤梁中间的凹槽里</p>
      <div className="mt-1 grid grid-cols-3 gap-2">
        {question.options.map((option, index) => (
          <button
            key={index}
            type="button"
            data-testid={'scale-weight-' + index}
            onClick={() => {
              if (locked) return;
              onChoose(index);
            }}
            disabled={locked}
            className="rounded-2xl border-b-4 border-[#c98a5e] bg-gradient-to-b from-[#ffe3c8] to-[#ffc79a] py-3 text-2xl font-black text-[#5b4032] shadow-[0_2px_0_rgba(150,96,66,0.25)] transition active:translate-y-1 active:border-b-0 disabled:opacity-40"
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
