'use client';

import { useState } from 'react';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { sfxClick } from '@/lib/sfx';
import { TONE_CURVES, TONE_NAMES, toneOf } from './machine-meta';

interface ToneMachineProps {
  question: PracticeQuestion;
  locked: boolean;
  onChoose: (optionIndex: number) => void;
}

/**
 * 声调轨道：四条音高曲线（一平、二升、三拐、四降），孩子听完把音符送到他听到的那条轨道，
 * 再按「播放」。轨道与选项不是同一顺序——必须真的听出调号，不能按位置蒙。
 */
export function ToneMachine({ question, locked, onChoose }: ToneMachineProps) {
  const [track, setTrack] = useState<number | null>(null);

  const play = () => {
    if (locked || track === null) return;
    const index = question.options.findIndex((option) => toneOf(option) === track);
    if (index >= 0) onChoose(index);
  };

  return (
    <div
      data-testid="machine-tone"
      className="mt-3 rounded-2xl bg-gradient-to-b from-[#d9f0e2] to-[#c0e6d2] p-3 ring-1 ring-[#a9d8bf]"
    >
      <div className="space-y-1.5">
        {TONE_NAMES.map((name, i) => {
          const tone = i + 1;
          const active = track === tone;
          return (
            <button
              key={tone}
              type="button"
              data-testid={'tone-track-' + tone}
              onClick={() => {
                if (locked) return;
                setTrack(tone);
                try {
                  sfxClick();
                } catch {
                  /* 音效异常不影响选择 */
                }
              }}
              disabled={locked}
              className={
                'flex w-full items-center gap-2 rounded-xl border px-2 py-1.5 transition ' +
                (active
                  ? 'border-[#e98a8a] bg-white shadow-[0_0_0_2px_rgba(233,138,138,0.25)]'
                  : 'border-[#bfe0cf] bg-white/65')
              }
            >
              <span
                className={
                  'w-9 shrink-0 text-xs font-black ' +
                  (active ? 'text-[#225c48]' : 'text-[#6b5040]')
                }
              >
                {name}
              </span>
              <svg viewBox="0 0 80 36" className="h-8 flex-1" aria-hidden="true">
                <path
                  d={TONE_CURVES[i]}
                  fill="none"
                  stroke={active ? '#d96b6b' : '#a08f7e'}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <span className="w-6 text-center text-lg">{active ? '🎵' : '·'}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        data-testid="tone-confirm"
        onClick={play}
        disabled={locked || track === null}
        className="mt-2 w-full rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition active:scale-95 disabled:opacity-40"
      >
        {track === null ? '先选一条轨道' : '播放这条声调 ▶'}
      </button>
    </div>
  );
}
