'use client';

import { useState } from 'react';
import { sfxClick } from '@/lib/sfx';

interface LetterWheelProps {
  letters: readonly string[];
  locked?: boolean;
  onAnswer: (letter: string) => void;
}

const RADIUS = 96;

function ringCls(active: boolean): string {
  if (active) {
    return 'absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full text-sm font-black transition scale-125 bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] text-[#4a2c1c] shadow-[0_3px_0_#c97c48] shadow';
  }
  return 'absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white text-sm font-black text-[#5b4032] shadow-[0_2px_0_#e2c9ae] ring-1 ring-[#ecd6c1] transition';
}

export function LetterWheel({ letters, locked = false, onAnswer }: LetterWheelProps) {
  const [index, setIndex] = useState(0);
  const total = letters.length;
  const current = letters[Math.min(index, total - 1)];

  const move = (delta: number) => {
    if (locked) return;
    setIndex((prev) => (prev + delta + total) % total);
    try {
      sfxClick();
    } catch {}
  };

  const jump = (target: number) => {
    if (locked) return;
    setIndex(target);
    try {
      sfxClick();
    } catch {}
  };

  return (
    <div
      data-testid="letter-wheel"
      className="mt-3 rounded-2xl bg-[#fdf3e7] p-3 ring-1 ring-[#ecd6c1]"
    >
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          data-testid="wheel-prev"
          onClick={() => move(-1)}
          disabled={locked}
          aria-label="往前一格"
          className="h-10 w-10 rounded-full bg-white text-lg font-black text-[#7a5a44] shadow active:scale-90 disabled:opacity-40"
        >
          ◀
        </button>
        <div className="flex min-w-20 flex-col items-center">
          <span className="text-[10px] font-bold text-[#a08a78]">指针指到</span>
          <span
            data-testid="wheel-current"
            data-letter={current}
            className="text-4xl font-black text-[#4f3a2c]"
          >
            {current}
          </span>
        </div>
        <button
          type="button"
          data-testid="wheel-next"
          onClick={() => move(1)}
          disabled={locked}
          aria-label="往后一格"
          className="h-10 w-10 rounded-full bg-white text-lg font-black text-[#7a5a44] shadow active:scale-90 disabled:opacity-40"
        >
          ▶
        </button>
      </div>

      <div className="relative mx-auto mt-2 h-56 w-56">
        {letters.map((letter, i) => {
          const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
          const left = 50 + (Math.cos(angle) * RADIUS * 100) / 224;
          const top = 50 + (Math.sin(angle) * RADIUS * 100) / 224;
          return (
            <button
              key={letter}
              type="button"
              data-testid={'wheel-letter-' + i}
              data-letter={letter}
              data-active={letter === current ? '1' : '0'}
              onClick={() => jump(i)}
              disabled={locked}
              style={{ left: left + '%', top: top + '%' }}
              className={ringCls(letter === current)}
            >
              {letter}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="wheel-confirm"
        onClick={() => {
          if (locked) return;
          onAnswer(current);
        }}
        disabled={locked}
        className="mt-1 w-full rounded-xl bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] py-2.5 text-base font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] active:scale-95 disabled:opacity-50"
      >
        {'就是 ' + current + ' ✓'}
      </button>
    </div>
  );
}
