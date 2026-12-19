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
    return 'absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full text-sm font-black transition scale-125 bg-gradient-to-r from-moko-yellow to-moko-gold text-white shadow';
  }
  return 'absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full text-sm font-black transition bg-white text-violet-700 shadow-sm ring-1 ring-violet-200';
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
      className="mt-3 rounded-2xl bg-violet-50 p-3 ring-1 ring-violet-200"
    >
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          data-testid="wheel-prev"
          onClick={() => move(-1)}
          disabled={locked}
          aria-label="往前一格"
          className="h-10 w-10 rounded-full bg-white text-lg font-black text-violet-700 shadow active:scale-90 disabled:opacity-40"
        >
          ◀
        </button>
        <div className="flex min-w-20 flex-col items-center">
          <span className="text-[10px] font-bold text-violet-500">指针指到</span>
          <span
            data-testid="wheel-current"
            data-letter={current}
            className="text-4xl font-black text-violet-900"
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
          className="h-10 w-10 rounded-full bg-white text-lg font-black text-violet-700 shadow active:scale-90 disabled:opacity-40"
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
        className="mt-1 w-full rounded-xl bg-gradient-to-r from-moko-purple to-moko-violet py-2.5 text-base font-black text-white shadow active:scale-95 disabled:opacity-50"
      >
        {'就是 ' + current + ' ✓'}
      </button>
    </div>
  );
}
