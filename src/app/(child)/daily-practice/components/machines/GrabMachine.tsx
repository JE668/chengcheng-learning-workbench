'use client';

import type { PracticeQuestion } from '@/lib/daily-practice';

interface GrabMachineProps {
  question: PracticeQuestion;
  locked: boolean;
  onChoose: (optionIndex: number) => void;
}

const HOLDERS = ['🐰', '🐻', '🐼', '🦊'];

/**
 * 抓萌可：四只萌可举着牌子在草坡上蹦，孩子点中举着正确答案的那只把它抓住。
 * 用于没有更好机关的题型（识字、谜语、谚语、古诗、错题重练）。
 */
export function GrabMachine({ question, locked, onChoose }: GrabMachineProps) {
  const longOpts = question.options.some((option) => option.length > 6);
  return (
    <div
      data-testid="machine-grab"
      className="mt-3 rounded-2xl bg-gradient-to-b from-[#123a2a]/90 to-[#0b2418]/90 p-3 ring-1 ring-emerald-300/20"
    >
      <div className={'grid gap-2 ' + (longOpts ? 'grid-cols-1' : 'grid-cols-2')}>
        {question.options.map((option, index) => (
          <button
            key={index}
            type="button"
            data-testid={'grab-moko-' + index}
            onClick={() => {
              if (locked) return;
              onChoose(index);
            }}
            disabled={locked}
            className={
              'group flex items-center gap-2 rounded-2xl bg-white/8 px-2 py-2 text-left ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-white/15 hover:ring-emerald-300/50 active:scale-95 disabled:opacity-50 ' +
              (index % 2 === 0 ? '-rotate-1' : 'rotate-1')
            }
          >
            <span
              aria-hidden="true"
              className="animate-[mokoBounce_1.6s_ease-in-out_infinite] text-3xl"
              style={{ animationDelay: index * 180 + 'ms' }}
            >
              {HOLDERS[index % HOLDERS.length]}
            </span>
            <span
              className={
                'min-w-0 flex-1 rounded-lg bg-[#fff6dd] px-2 py-1 font-black text-violet-900 shadow-[0_2px_0_#c9b48a] ' +
                (longOpts ? 'text-sm leading-snug' : 'text-xl')
              }
            >
              {option}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
