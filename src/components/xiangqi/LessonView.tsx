'use client';

import { useMemo, useState } from 'react';
import { applyMove, parseBoard, type Move } from '@/lib/xiangqi/board';
import type { Lesson } from '@/lib/xiangqi/lessons';
import { sfxClick, sfxStar } from '@/lib/sfx';
import { QuestBar, QUEST_BTN, QUEST_BTN_GHOST } from '@/components/pinyin-quest/QuestScene';
import XiangqiBoard from './XiangqiBoard';

/**
 * 一课演示：棋盘 + 逐步解说。
 *
 * 盘面由「起始盘面走完前 N 步」现算（useMemo），不存棋盘 state——
 * 这样「上一步 / 下一步 / 重来」只是改 N，盘面永远不会和步数对不上。
 */
export default function LessonView({
  lesson,
  onDone,
  onBack,
}: {
  lesson: Lesson;
  onDone: () => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const total = lesson.steps.length;
  const { board, last } = useMemo(() => {
    let b = parseBoard(lesson.board);
    let lastMove: Move | null = null;
    for (let i = 0; i < step; i++) {
      const s = lesson.steps[i];
      lastMove = { from: s.from, to: s.to };
      b = applyMove(b, lastMove);
    }
    return { board: b, last: lastMove };
  }, [lesson, step]);

  const done = step >= total;
  const say = step === 0 ? lesson.summary : lesson.steps[step - 1].say;

  return (
    <div
      data-testid="xq-lesson"
      className="flex flex-1 flex-col pb-[calc(5.25rem_+_env(safe-area-inset-bottom))] md:pb-0"
    >
      <QuestBar onBack={onBack} title={lesson.title} right={lesson.tag} />
      <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-start">
        <div className="md:flex-1">
          <XiangqiBoard board={board} last={last} testid="xq-lesson-board" />
        </div>
        <div className="flex flex-col gap-2 md:w-80">
          <div
            data-testid="xq-say"
            className="rounded-2xl bg-[#fff4dc] p-3 text-sm font-bold leading-relaxed text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)]"
          >
            <div className="mb-1 text-[11px] font-black tracking-wide text-[#8a5a2d]">
              第 {step} / {total} 步
            </div>
            {say}
          </div>
          {done ? (
            <div
              data-testid="xq-takeaway"
              className="rounded-2xl bg-emerald-900/60 p-3 text-sm font-bold leading-relaxed text-emerald-50 ring-1 ring-emerald-300/40"
            >
              {lesson.takeaway}
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="xq-reset"
              className={QUEST_BTN_GHOST + ' py-2'}
              onClick={() => {
                sfxClick();
                setStep(0);
              }}
            >
              重来
            </button>
            <button
              type="button"
              data-testid="xq-prev"
              disabled={step === 0}
              className={QUEST_BTN_GHOST + ' py-2'}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              上一步
            </button>
            {done ? (
              <button
                type="button"
                data-testid="xq-done"
                className={QUEST_BTN + ' py-2'}
                onClick={() => {
                  sfxStar();
                  onDone();
                }}
              >
                学会了 ✓
              </button>
            ) : (
              <button
                type="button"
                data-testid="xq-next"
                className={QUEST_BTN + ' py-2'}
                onClick={() => {
                  sfxClick();
                  setStep((s) => Math.min(total, s + 1));
                }}
              >
                下一步
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
