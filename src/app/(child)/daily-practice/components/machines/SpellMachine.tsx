'use client';

import { useMemo, useState } from 'react';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { sfxClick } from '@/lib/sfx';
import { seedOf, spellBlocks, wrongIndexOf } from './machine-meta';

/** 拼词机关只接英语单词题（machineFor 已保证，这里用类型再兜一次）。 */
type EnglishQuestion = Extract<PracticeQuestion, { kind: 'english' }>;

interface SpellMachineProps {
  question: EnglishQuestion;
  locked: boolean;
  onChoose: (optionIndex: number) => void;
}

/**
 * 字母积木台：字母块被摊在台面上，孩子按顺序把它们塞进槽位，拼满即判定。
 * 拼出的词正好是某个选项时按那个选项结算；拼成别的词（含干扰字母）算错。
 */
export function SpellMachine({ question, locked, onChoose }: SpellMachineProps) {
  const word = question.word.toLowerCase();
  const blocks = useMemo(() => spellBlocks(word, seedOf(question.id)), [question.id, word]);
  const [picked, setPicked] = useState<number[]>([]);

  const reset = () => setPicked([]);

  const push = (blockIndex: number) => {
    if (locked || picked.includes(blockIndex)) return;
    const next = [...picked, blockIndex];
    setPicked(next);
    try {
      sfxClick();
    } catch {
      /* 音效异常不影响拼写 */
    }
    if (next.length < word.length) return;
    const spelled = next.map((index) => blocks[index]).join('');
    if (spelled === word) {
      onChoose(question.answer);
      return;
    }
    onChoose(wrongIndexOf(question, spelled));
  };

  const slots = Array.from({ length: word.length }, (_, i) =>
    picked[i] === undefined ? null : blocks[picked[i]]
  );

  return (
    <div
      data-testid="machine-spell"
      className="mt-3 rounded-2xl bg-[#0d0a1a]/80 p-3 ring-1 ring-white/10"
    >
      <div className="flex justify-center gap-1.5">
        {slots.map((letter, i) => (
          <span
            key={i}
            data-testid={'spell-slot-' + i}
            data-filled={letter ? '1' : '0'}
            className={
              'flex h-11 w-9 items-center justify-center rounded-lg border-b-4 text-xl font-black uppercase ' +
              (letter
                ? 'border-amber-600 bg-amber-300 text-amber-950'
                : 'border-white/20 bg-white/5 text-white/30')
            }
          >
            {letter ?? '_'}
          </span>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {blocks.map((letter, index) => {
          const used = picked.includes(index);
          return (
            <button
              key={index}
              type="button"
              data-testid={'spell-block-' + index}
              onClick={() => push(index)}
              disabled={locked || used}
              className={
                'h-12 w-11 rounded-xl border-b-4 text-2xl font-black uppercase transition ' +
                (used
                  ? 'border-slate-700 bg-slate-800/60 text-slate-600'
                  : 'border-amber-700 bg-gradient-to-b from-amber-200 to-amber-400 text-amber-950 active:translate-y-0.5')
              }
            >
              {letter}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="spell-reset"
        onClick={reset}
        disabled={locked || picked.length === 0}
        className="mt-2 w-full rounded-full bg-white/10 py-2 text-sm font-bold text-white/70 disabled:opacity-30"
      >
        ↺ 收回字母
      </button>
    </div>
  );
}
