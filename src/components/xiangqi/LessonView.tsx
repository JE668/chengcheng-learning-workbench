'use client';

import { useMemo, useState } from 'react';
import { applyMove, at, legalMoves, parseBoard, type Move, type Pos } from '@/lib/xiangqi/board';
import type { Lesson } from '@/lib/xiangqi/lessons';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { QuestBar, QUEST_BTN, QUEST_BTN_GHOST } from '@/components/pinyin-quest/QuestScene';
import XiangqiBoard from './XiangqiBoard';

const WRONG_TIP = '这步不对。点那枚该动的子，再点它要去的点。';

/**
 * 一课演示：棋盘 + 逐步解说，最后一步留给孩子亲手走。
 *
 * 盘面由「起始盘面走完前 N 步」现算（useMemo），不存棋盘 state——
 * 这样「上一步 / 下一步 / 重来」只是改 N，盘面永远不会和步数对不上。
 *
 * 到了最后一步不自动播：孩子必须自己点那枚子、点落点，走对了才算学过。
 * 走错盘面不动、子退回去，可以接着试；「看答案」也能直接播过去。
 */
export default function LessonView({
  lesson,
  onDone,
  onBack,
}: {
  lesson: Lesson;
  onDone: (hand: boolean) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [tip, setTip] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [hand, setHand] = useState(false);
  const [watched, setWatched] = useState(false);

  const total = lesson.steps.length;
  const lastStep = lesson.steps[total - 1];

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

  // 最后一步的起点盘面：用来知道该谁走、以及该动哪枚子
  const drill = useMemo(() => {
    let b = parseBoard(lesson.board);
    for (let i = 0; i < total - 1; i++) b = applyMove(b, lesson.steps[i]);
    const piece = at(b, lastStep.from);
    return { side: piece ? piece.side : null, empty: !piece };
  }, [lesson, total, lastStep]);

  const done = step >= total;
  const atDrill = !done && step === total - 1;
  const targets = atDrill && selected ? legalMoves(board, selected).map((m) => m.to) : [];

  const say = atDrill
    ? (drill.side === 'black' ? '现在轮到黑方，你来走：' : '最后一步你来走：') + lastStep.say
    : step === 0
      ? lesson.summary
      : lesson.steps[step - 1].say;

  function pick(p: Pos) {
    if (selected) {
      const hit = legalMoves(board, selected).find((m) => m.to.r === p.r && m.to.c === p.c);
      if (hit) {
        if (
          selected.r === lastStep.from.r &&
          selected.c === lastStep.from.c &&
          p.r === lastStep.to.r &&
          p.c === lastStep.to.c
        ) {
          sfxCorrect();
          setSelected(null);
          setHand(true);
          setTip('走对了！');
          setStep(total);
          return;
        }
        sfxWrong();
        setSelected(null);
        setShakeKey((k) => k + 1);
        setTip(WRONG_TIP);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(30);
        }
        return;
      }
    }
    const piece = at(board, p);
    if (piece && piece.side === drill.side) {
      sfxClick();
      setSelected(p);
      setTip('');
      return;
    }
    setSelected(null);
  }

  function back() {
    if (step === 0) return;
    sfxClick();
    setStep((s) => Math.max(0, s - 1));
    setSelected(null);
    setTip('');
    setHand(false);
    setWatched(false);
  }

  return (
    <div
      data-testid="xq-lesson"
      className="flex flex-1 flex-col pb-[calc(5.25rem_+_env(safe-area-inset-bottom))] md:pb-0"
    >
      <QuestBar onBack={onBack} title={lesson.title} right={lesson.tag} />
      <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-start">
        <div
          key={shakeKey}
          className={
            'md:flex-1' +
            (shakeKey > 0 && tip === WRONG_TIP ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <XiangqiBoard
            board={board}
            selected={atDrill ? selected : null}
            targets={targets}
            last={last}
            disabled={!atDrill}
            onPick={atDrill ? pick : undefined}
            testid="xq-lesson-board"
          />
        </div>
        <div className="flex flex-col gap-2 md:w-80">
          <div
            data-testid="xq-say"
            className="rounded-2xl bg-[#fff4dc] p-3 text-sm font-bold leading-relaxed text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)]"
          >
            <div className="mb-1 text-[11px] font-black tracking-wide text-[#8a5a2d]">
              {atDrill
                ? '第 ' + total + ' / ' + total + ' 步 · 你来走'
                : '第 ' + step + ' / ' + total + ' 步'}
            </div>
            {say}
          </div>
          {atDrill ? (
            <div
              data-testid="xq-drill"
              className="rounded-2xl bg-[#1d1440] p-3 text-xs font-bold leading-relaxed text-white/80 ring-1 ring-white/15"
            >
              {total >= 2 ? (
                <div data-testid="xq-drill-prev" className="mb-1 text-white/55">
                  上一手：{lesson.steps[total - 2].say}
                </div>
              ) : null}
              🎯 轮到你了：点一枚{drill.side === 'black' ? '黑' : '红'}子，再点它要去的点。
              {tip ? (
                <div data-testid="xq-drill-tip" className="mt-1 text-[13px] text-amber-200">
                  {tip}
                </div>
              ) : null}
            </div>
          ) : null}
          {done ? (
            <div
              data-testid="xq-takeaway"
              className="rounded-2xl bg-emerald-900/60 p-3 text-sm font-bold leading-relaxed text-emerald-50 ring-1 ring-emerald-300/40"
            >
              {hand ? (
                <div data-testid="xq-hand" className="mb-1 text-[13px] text-amber-200">
                  🎯 你亲手走对了这一步
                </div>
              ) : null}
              {watched ? (
                <div data-testid="xq-watched" className="mb-1 text-[13px] text-white/60">
                  （这一步是看答案学会的，下次自己走一遍）
                </div>
              ) : null}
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
                setSelected(null);
                setTip('');
                setHand(false);
                setWatched(false);
              }}
            >
              重来
            </button>
            {atDrill ? (
              <button
                type="button"
                data-testid="xq-hint"
                className={QUEST_BTN + ' py-2'}
                onClick={() => {
                  sfxClick();
                  setSelected(lastStep.from);
                  setTip('亮起来的点，是这枚子能去的地方。');
                }}
              >
                提示
              </button>
            ) : (
              <button
                type="button"
                data-testid="xq-prev"
                disabled={step === 0}
                className={QUEST_BTN_GHOST + ' py-2'}
                onClick={back}
              >
                上一步
              </button>
            )}
            {done ? (
              <button
                type="button"
                data-testid="xq-done"
                className={QUEST_BTN + ' py-2'}
                onClick={() => {
                  sfxStar();
                  onDone(hand);
                }}
              >
                学会了 ✓
              </button>
            ) : atDrill ? (
              <button
                type="button"
                data-testid="xq-answer"
                className={QUEST_BTN_GHOST + ' py-2 text-white/70'}
                onClick={() => {
                  sfxClick();
                  setWatched(true);
                  setSelected(null);
                  setStep(total);
                }}
              >
                看答案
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
