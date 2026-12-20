'use client';

import { useMemo, useState } from 'react';
import {
  allLegalMoves,
  applyMove,
  at,
  isInCheck,
  legalMoves,
  moveKey,
  type Board,
  type Move,
  type Pos,
} from '@/lib/xiangqi/board';
import { bestMove } from '@/lib/xiangqi/engine';
import { endgameBoard, type Endgame } from '@/lib/xiangqi/endgames';
import { moveToNotation } from '@/lib/xiangqi/notation';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { QuestBar, QUEST_BTN, QUEST_BTN_GHOST } from '@/components/pinyin-quest/QuestScene';
import XiangqiBoard from './XiangqiBoard';

const WRONG_TIP = '这步走不了。点你自己的一枚子，再点它要去的地方。';
const DEPTH = 3;

/**
 * 残局对战：孩子执红，萌可执黑（引擎应手）。
 *
 * 和杀法题的区别：杀法题只有一步或两步，答案唯一；这里对面会真的应手，
 * 孩子要连着走好几步把将逼到边上——这是「课都学完了，到底会不会下」的那一步。
 *
 * 引擎是纯函数，同一局面永远走同一步，孩子重来时对面不会突然换招；
 * 走棋同步算（残局只有两三子，深度 3 也就几十毫秒），所以不用 setTimeout 造思考动画。
 */
export default function EndgameView({
  endgame,
  onWin,
  onBack,
  onNext,
}: {
  endgame: Endgame;
  onWin: (hand: boolean) => void;
  onBack: () => void;
  onNext?: () => void;
}) {
  const start = useMemo(() => endgameBoard(endgame), [endgame]);
  const [board, setBoard] = useState<Board>(start);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [moves, setMoves] = useState(0);
  const [last, setLast] = useState<Move | null>(null);
  const [tip, setTip] = useState('');
  const [hinted, setHinted] = useState(false);
  const [phase, setPhase] = useState<'play' | 'won' | 'lost'>('play');
  const [how, setHow] = useState<'mate' | 'stuck' | 'out' | 'mated'>('mate');
  const [shakeKey, setShakeKey] = useState(0);

  const targets = selected ? legalMoves(board, selected).map((m) => m.to) : [];
  const playing = phase === 'play';

  function reset() {
    sfxClick();
    setBoard(start);
    setSelected(null);
    setMoves(0);
    setLast(null);
    setTip('');
    setHinted(false);
    setPhase('play');
  }

  // 黑方应手 + 判结果：黑方一步都走不了算赢（将死/困毙），自己没棋走了算输。
  function reply(after: Board, used: number, before: Board, mine: Move) {
    if (allLegalMoves(after, 'black').length === 0) {
      setBoard(after);
      setHow(isInCheck(after, 'black') ? 'mate' : 'stuck');
      setPhase('won');
      sfxStar();
      onWin(!hinted);
      return;
    }
    const answer = bestMove(after, 'black', DEPTH);
    if (!answer) {
      setBoard(after);
      setHow('stuck');
      setPhase('won');
      sfxStar();
      onWin(!hinted);
      return;
    }
    const next = applyMove(after, answer);
    setBoard(next);
    setLast(answer);
    if (allLegalMoves(next, 'red').length === 0) {
      setHow('mated');
      setPhase('lost');
      sfxWrong();
      return;
    }
    if (used >= endgame.goal) {
      setHow('out');
      setPhase('lost');
      return;
    }
    setTip(
      '你走了 ' +
        moveToNotation(before, mine) +
        '，萌可应 ' +
        moveToNotation(after, answer) +
        '。轮到你了。'
    );
  }

  function pick(p: Pos) {
    if (!playing) return;
    const piece = at(board, p);
    if (selected) {
      const move: Move = { from: selected, to: p };
      const legal = legalMoves(board, selected).some((m) => moveKey(m) === moveKey(move));
      if (legal) {
        const after = applyMove(board, move);
        setSelected(null);
        setLast(move);
        setMoves(moves + 1);
        sfxCorrect();
        reply(after, moves + 1, board, move);
        return;
      }
      if (piece && piece.side === 'red') {
        sfxClick();
        setSelected(p);
        setTip('');
        return;
      }
      sfxWrong();
      setShakeKey((k) => k + 1);
      setTip(WRONG_TIP);
      setSelected(null);
      return;
    }
    if (piece && piece.side === 'red') {
      sfxClick();
      setSelected(p);
      setTip('');
      return;
    }
    setShakeKey((k) => k + 1);
    setTip('先点一枚红子，再点它要去的点。');
  }

  // 提示只给思路 + 点亮一枚该动的子，不直接说落点；点过提示就不记「亲手」
  function hint() {
    sfxClick();
    const m = bestMove(board, 'red', DEPTH);
    setHinted(true);
    setSelected(m ? m.from : null);
    setTip(endgame.hint);
  }

  return (
    <div
      data-testid="xq-endgame"
      className="flex flex-1 flex-col pb-[calc(5.25rem_+_env(safe-area-inset-bottom))] md:pb-0"
    >
      <QuestBar onBack={onBack} title={endgame.title} right={endgame.tag} />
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
            selected={selected}
            targets={targets}
            last={last}
            disabled={!playing}
            onPick={playing ? pick : undefined}
            testid="xq-eg-board"
          />
        </div>
        <div className="flex flex-col gap-2 md:w-80">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#1d1440] p-2.5 text-xs font-black ring-1 ring-white/15">
            <span
              data-testid="xq-eg-moves"
              data-moves={String(moves)}
              className="tabular-nums text-white/85"
            >
              已走 {moves} 步
            </span>
            <span data-testid="xq-eg-goal" className="tabular-nums text-[#ffe9a8]">
              上限 {endgame.goal} 步
            </span>
          </div>
          <div
            data-testid="xq-eg-say"
            className="rounded-2xl bg-[#fff4dc] p-3 text-sm font-bold leading-relaxed text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)]"
          >
            <div className="mb-1 text-[11px] font-black tracking-wide text-[#8a5a2d]">
              👾 萌可（黑方）
            </div>
            {endgame.enemy}
            <div className="mt-2 text-xs font-bold text-[#5a3a1a]">{endgame.desc}</div>
          </div>
          {tip ? (
            <div
              data-testid="xq-eg-tip"
              className="rounded-2xl bg-[#1d1440] p-2.5 text-xs font-bold leading-relaxed text-amber-200 ring-1 ring-white/15"
            >
              {tip}
            </div>
          ) : null}
          {phase === 'won' ? (
            <div
              data-testid="xq-eg-win"
              className="rounded-2xl bg-emerald-900/60 p-3 text-sm font-bold leading-relaxed text-emerald-50 ring-1 ring-emerald-300/40"
            >
              {how === 'mate' ? '🎉 将死！萌可的将没地方躲了。' : '🎉 困毙！萌可一步都走不了。'}
              <div className="mt-1 text-xs text-white/70">
                用了 {moves} 步（上限 {endgame.goal} 步）。
              </div>
              {hinted ? (
                <div className="mt-1 text-xs text-white/60">
                  （这局点过提示，算学会，下次不点提示再来一遍）
                </div>
              ) : null}
            </div>
          ) : null}
          {phase === 'lost' ? (
            <div
              data-testid="xq-eg-lose"
              className="rounded-2xl bg-rose-950/70 p-3 text-sm font-bold leading-relaxed text-rose-50 ring-1 ring-rose-300/40"
            >
              {how === 'out'
                ? '⌛ 步数用完了。把将往边上赶，别在原地转。'
                : '😵 你的帅被将死了。先护住自己，再想着杀。'}
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="xq-eg-restart"
              className={QUEST_BTN_GHOST + ' py-2'}
              onClick={reset}
            >
              重来
            </button>
            {phase === 'play' ? (
              <button
                type="button"
                data-testid="xq-eg-hint"
                className={QUEST_BTN_GHOST + ' py-2'}
                onClick={hint}
              >
                提示
              </button>
            ) : (
              <button
                type="button"
                data-testid="xq-eg-again"
                className={QUEST_BTN + ' py-2'}
                onClick={reset}
              >
                再来一局
              </button>
            )}
            <button
              type="button"
              data-testid="xq-eg-back"
              className={QUEST_BTN + ' py-2'}
              onClick={() => {
                sfxClick();
                onBack();
              }}
            >
              {phase === 'won' ? '通关 ✓' : '返回'}
            </button>
          </div>
          {phase === 'won' && onNext ? (
            <button
              type="button"
              data-testid="xq-eg-next"
              className={QUEST_BTN + ' w-full py-2'}
              onClick={() => {
                sfxStar();
                onNext();
              }}
            >
              下一关 →
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
