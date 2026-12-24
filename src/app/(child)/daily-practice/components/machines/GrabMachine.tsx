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
      className="mt-3 rounded-2xl bg-gradient-to-b from-[#d9f0e2] to-[#bfe3cf] p-3 ring-1 ring-[#a9d8bf]"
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
              'group flex items-center gap-2 rounded-2xl bg-white/80 px-2 py-2 text-left ring-1 ring-[#a9d8bf] transition hover:-translate-y-0.5 hover:bg-white hover:ring-[#f2a66a] active:scale-95 disabled:opacity-50 ' +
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
                'min-w-0 flex-1 rounded-lg bg-[#fffaf0] px-2 py-1 font-black text-[#4f3a2c] shadow-[0_2px_0_#d9c3a2] ' +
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
