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
      <div className="flex h-16 w-16 flex-wrap content-center items-center justify-center gap-0.5 rounded-b-[2rem] border-2 border-white/25 bg-white/5 px-1">
        {Array.from({ length: dots }, (_, i) => (
          <span
            key={i}
            className="h-2 w-2 rounded-full bg-amber-300/90 shadow-[0_0_6px_rgba(252,211,77,0.7)]"
          />
        ))}
      </div>
      <span className="text-xs font-black tabular-nums text-amber-200">{label}</span>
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
      className="mt-3 rounded-2xl bg-[#0d0a1a]/80 p-3 ring-1 ring-white/10"
    >
      <div className="flex items-end justify-center gap-6">
        <Pan count={pan ? pan.left : 0} label={pan ? String(pan.left) : '?'} />
        <div className="flex flex-col items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-white/40" />
          <div
            data-testid="scale-beam"
            style={{ transform: 'rotate(' + tilt + 'deg)' }}
            className="flex h-2 w-24 items-center justify-center rounded-full bg-gradient-to-r from-slate-300/80 via-white to-slate-300/80 transition-transform duration-500"
          />
          <div className="h-14 w-1.5 rounded-full bg-white/25" />
          <div className="h-2 w-16 rounded-full bg-white/20" />
        </div>
        <Pan count={pan ? pan.right : 0} label={pan ? String(pan.right) : '?'} />
      </div>

      <p className="mt-2 text-center text-[11px] text-white/60">把符号砝码放进秤梁中间的凹槽里</p>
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
            className="rounded-2xl border-b-4 border-slate-500/60 bg-gradient-to-b from-slate-200 to-slate-400 py-3 text-2xl font-black text-slate-900 shadow-lg transition active:translate-y-1 active:border-b-0 disabled:opacity-40"
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
