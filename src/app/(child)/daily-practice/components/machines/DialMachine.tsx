'use client';

import { useMemo, useState } from 'react';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { sfxClick } from '@/lib/sfx';

interface DialMachineProps {
  question: PracticeQuestion;
  /** 本题已答对：机关锁死，只等页面翻页 */
  locked: boolean;
  onChoose: (optionIndex: number) => void;
}

/**
 * 数字拨号盘：算式给在题面上，答案必须自己算出来再拨到刻度上。
 * 刻度只标数值、不打乱顺序，孩子算错了拨到隔壁数字就是错——不能靠「认选项形状」蒙。
 */
export function DialMachine({ question, locked, onChoose }: DialMachineProps) {
  const dial = useMemo(() => {
    return question.options
      .map((option, index) => ({ value: Number(option), index }))
      .sort((a, b) => a.value - b.value);
  }, [question]);
  const [pos, setPos] = useState(() => Math.floor((dial.length - 1) / 2));
  const safePos = Math.min(pos, dial.length - 1);
  const current = dial[safePos];

  const move = (delta: number) => {
    if (locked) return;
    const next = safePos + delta;
    if (next < 0 || next >= dial.length) return;
    setPos(next);
    try {
      sfxClick();
    } catch {
      /* 音效异常不影响拨号 */
    }
  };

  const confirm = () => {
    if (locked) return;
    onChoose(current.index);
  };

  return (
    <div
      data-testid="machine-dial"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'Enter') confirm();
      }}
      className="mt-3 rounded-2xl bg-[#0d0a1a]/80 p-3 ring-1 ring-white/10 outline-none focus:ring-emerald-300/40"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="dial-prev"
          aria-label="向左拨一格"
          onClick={() => move(-1)}
          disabled={locked || safePos === 0}
          className="h-12 w-12 shrink-0 rounded-full bg-white/10 text-xl font-black text-white/80 transition active:scale-90 disabled:opacity-30"
        >
          ◀
        </button>
        <div className="min-w-0 flex-1 rounded-xl bg-black/70 px-3 py-1.5 text-center ring-1 ring-emerald-300/30">
          <p className="text-[9px] tracking-[0.3em] text-emerald-300/60">ANSWER DIAL</p>
          <p
            data-testid="dial-value"
            className="font-mono text-3xl font-black tabular-nums text-emerald-300"
          >
            {current.value}
          </p>
        </div>
        <button
          type="button"
          data-testid="dial-next"
          aria-label="向右拨一格"
          onClick={() => move(1)}
          disabled={locked || safePos === dial.length - 1}
          className="h-12 w-12 shrink-0 rounded-full bg-white/10 text-xl font-black text-white/80 transition active:scale-90 disabled:opacity-30"
        >
          ▶
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between gap-1">
        {dial.map((entry, index) => {
          const active = index === safePos;
          return (
            <button
              key={entry.index}
              type="button"
              data-testid={'dial-tick-' + index}
              aria-label={'拨到 ' + entry.value}
              onClick={() => {
                if (locked) return;
                setPos(index);
              }}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span
                className={
                  'w-full rounded-full transition-all ' +
                  (active ? 'h-5 bg-emerald-300' : 'h-2.5 bg-white/25')
                }
              />
              <span
                className={
                  'text-xs font-bold tabular-nums ' +
                  (active ? 'text-emerald-300' : 'text-white/50')
                }
              >
                {entry.value}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="dial-confirm"
        onClick={confirm}
        disabled={locked}
        className="mt-3 w-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 py-3 text-base font-black text-emerald-950 transition active:scale-95 disabled:opacity-40"
      >
        确认拨号 ✓
      </button>
    </div>
  );
}
