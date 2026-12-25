'use client';

import { useMemo, useState } from 'react';
import {
  applyMove,
  at,
  legalMoves,
  parseBoard,
  type Board,
  type Move,
  type Pos,
} from '@/lib/xiangqi/board';
import type { Puzzle } from '@/lib/xiangqi/lessons';
import { moveToNotation } from '@/lib/xiangqi/notation';
import { blackReply, judgeRedMove, reasonText } from '@/lib/xiangqi/puzzle-session';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { QuestBar, QUEST_BTN, QUEST_BTN_GHOST } from '@/components/pinyin-quest/QuestScene';
import XiangqiBoard from './XiangqiBoard';

/**
 * 一道杀法题：点自己的子看能走哪，点落点落子。
 *
 * 判题交给 puzzle-session 的规则（不是比文本答案）：一步杀必须真将死，
 * 两步杀要保证黑方怎么应都还留着一手杀。走错了盘面不动，孩子可以接着试。
 */
export default function PuzzleView({
  puzzle,
  onSolved,
  onBack,
}: {
  puzzle: Puzzle;
  onSolved: (hand: boolean) => void;
  onBack: () => void;
}) {
  const start = useMemo(() => parseBoard(puzzle.board), [puzzle]);
  const [board, setBoard] = useState<Board>(start);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [last, setLast] = useState<Move | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [tip, setTip] = useState('轮到红方。先点一枚红子，看看它能走哪。');
  const [won, setWon] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [tries, setTries] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);

  const targets = selected ? legalMoves(board, selected) : [];

  function pick(p: Pos) {
    if (won) return;
    if (selected && targets.some((m) => m.to.r === p.r && m.to.c === p.c)) {
      play({ from: selected, to: p });
      return;
    }
    const piece = at(board, p);
    if (piece && piece.side === 'red') {
      sfxClick();
      setSelected(p);
      return;
    }
    setSelected(null);
  }

  function play(m: Move) {
    const res = judgeRedMove(board, m, puzzle.depth);
    setTries((n) => n + 1);
    if (!res.ok) {
      sfxWrong();
      setShakeKey((k) => k + 1);
      setSelected(null);
      setTip(reasonText(res.reason ?? 'not-mate'));
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(30);
      }
      return;
    }
    const notation = moveToNotation(board, m);
    const afterRed = applyMove(board, m);
    setSelected(null);
    setLast(m);
    if (res.solved) {
      setBoard(afterRed);
      setLines((ls) => [...ls, notation]);
      setWon(true);
      sfxStar();
      setTip('绝杀！' + puzzle.summary);
      onSolved(!answerOpen);
      return;
    }
    sfxCorrect();
    const reply = blackReply(afterRed);
    if (!reply) {
      setBoard(afterRed);
      setLines((ls) => [...ls, notation]);
      setTip('黑方没棋可走了。');
      return;
    }
    const replyText = moveToNotation(afterRed, reply);
    setBoard(applyMove(afterRed, reply));
    setLast(reply);
    setLines((ls) => [...ls, notation, replyText]);
    setTip('将军！黑方只能「' + replyText + '」。再看一眼：第二手落在哪？');
  }

  function reset() {
    sfxClick();
    setBoard(start);
    setSelected(null);
    setLast(null);
    setLines([]);
    setWon(false);
    setTries(0);
    setAnswerOpen(false);
    setHintOpen(false);
    setTip('重来一遍：先点一枚红子。');
  }

  return (
    <div
      data-testid="xq-puzzle"
      className="flex flex-1 flex-col pb-[calc(5.25rem_+_env(safe-area-inset-bottom))] md:pb-0"
    >
      <QuestBar onBack={onBack} title={puzzle.title} right={puzzle.tag} />
      <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-start">
        <div className="md:flex-1">
          <XiangqiBoard
            board={board}
            selected={selected}
            targets={targets.map((m) => m.to)}
            last={last}
            onPick={pick}
            disabled={won}
            testid="xq-puzzle-board"
          />
        </div>
        <div className="flex flex-col gap-2 md:w-80">
          <div
            key={shakeKey}
            data-testid="xq-tip"
            data-won={won ? 'true' : 'false'}
            className={
              'rounded-2xl p-3 text-sm font-bold leading-relaxed shadow-[0_4px_0_rgba(0,0,0,0.35)] ' +
              (won
                ? 'bg-emerald-200 text-emerald-950'
                : tries > 0
                  ? 'bg-[#fff4dc] text-[#2a1a3a] animate-[mokoShake_0.4s_ease-in-out]'
                  : 'bg-[#fff4dc] text-[#2a1a3a]')
            }
          >
            {tip}
          </div>
          {lines.length > 0 ? (
            <div
              data-testid="xq-moves"
              className="rounded-2xl bg-black/25 px-3 py-2 text-xs font-black tabular-nums text-white/75"
            >
              {lines.join(' · ')}
            </div>
          ) : null}
          {hintOpen ? (
            <div
              data-testid="xq-hint-text"
              className="rounded-2xl bg-amber-900/50 px-3 py-2 text-sm font-bold text-amber-50 ring-1 ring-[#f0d08a]/40"
            >
              提示：{puzzle.hint}
            </div>
          ) : null}
          {answerOpen ? (
            <div
              data-testid="xq-answer-text"
              className="rounded-2xl bg-rose-900/50 px-3 py-2 text-sm font-bold text-rose-50 ring-1 ring-rose-300/40"
            >
              答案：{puzzle.answer}
            </div>
          ) : null}
          {answerOpen && puzzle.branches && puzzle.branches.length > 0 ? (
            <div data-testid="xq-branches" className="flex flex-col gap-1.5">
              {puzzle.branches.map((b, i) => (
                <div
                  key={b.kind + i}
                  data-testid={'xq-branch-' + i}
                  data-kind={b.kind}
                  className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold leading-relaxed text-white/80 ring-1 ring-white/15"
                >
                  <span className={b.kind === 'reply' ? 'text-emerald-300' : 'text-rose-300'}>
                    {b.kind === 'reply' ? '将走 ' + b.move + '：' : '若 ' + b.move + '：'}
                  </span>
                  {b.say}
                </div>
              ))}
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="xq-hint"
              className={QUEST_BTN_GHOST + ' py-2'}
              onClick={() => {
                sfxClick();
                setHintOpen((v) => !v);
              }}
            >
              提示
            </button>
            <button
              type="button"
              data-testid="xq-answer"
              className={QUEST_BTN_GHOST + ' py-2'}
              onClick={() => {
                sfxClick();
                setAnswerOpen((v) => !v);
              }}
            >
              看答案
            </button>
            <button
              type="button"
              data-testid="xq-reset"
              className={QUEST_BTN + ' py-2'}
              onClick={reset}
            >
              重来
            </button>
          </div>
          <div data-testid="xq-tries" className="text-center text-xs font-black text-white/50">
            试了 {tries} 手 · {won ? '已解出' : '还没解出'}
          </div>
        </div>
      </div>
    </div>
  );
}
