'use client';

/**
 * 象棋每日一题（xiangqi-daily）
 *
 * 每天一道杀法题：题目由服务端发的种子决定（seed % 题表长度），所以同一局两端看到的是同一道题。
 * 走错不扣分——盘面不动，孩子可以一直试；只有「开提示」「看答案」才扣分，解出来才有分。
 * 这跟其它 GA 游戏一致：服务端按同一种子重放走法流水判分（game-verify.verifyXiangqiDaily）。
 */
import { useMemo, useRef, useState } from 'react';
import {
  applyMove,
  at,
  legalMoves,
  parseBoard,
  type Board,
  type Move,
  type Pos,
} from '@/lib/xiangqi/board';
import { moveToNotation } from '@/lib/xiangqi/notation';
import { blackReply, judgeRedMove, reasonText } from '@/lib/xiangqi/puzzle-session';
import {
  XIANGQI_DAILY_BASE,
  XIANGQI_DAILY_HINT_COST,
  XIANGQI_DAILY_MAX_HINTS,
  XIANGQI_DAILY_REVEAL_COST,
  puzzleForSeed,
  scoreDailyPuzzle,
} from '@/lib/game-rules/xiangqi-daily';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { buildRecap, saveRecap, type RecapAnswer } from '@/lib/game-recap';
import { recordTagMisses } from '@/lib/game-tags-log';
import { recordRunLog } from '@/lib/game-weekly';
import { pushRecentResult, timeSeed } from '@/lib/ga-engine';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useMountEffect } from '@/lib/use-mount-effect';
import XiangqiBoard from '@/components/xiangqi/XiangqiBoard';
import { QUEST_BTN, QUEST_BTN_GHOST } from '@/components/pinyin-quest/QuestScene';

interface Props {
  onFinish: (score: number) => void;
}

/** 首帧固定用这道题，保证 SSR 与客户端首屏一致（真种子在挂载后才换）。 */
const PREVIEW_SEED = 20261219;

/** 读当前时间（抽成模块函数，事件处理里调用不触发 react-hooks/purity） */
function nowMs(): number {
  return Date.now();
}

export default function XiangqiDaily({ onFinish }: Props) {
  const [seed, setSeed] = useState(PREVIEW_SEED);
  const puzzle = useMemo(() => puzzleForSeed(seed), [seed]);
  const start = useMemo(() => parseBoard(puzzle.board), [puzzle]);
  const [board, setBoard] = useState<Board>(start);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [last, setLast] = useState<Move | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [tip, setTip] = useState('轮到红方。先点一枚红子，看看它能走哪。');
  const [won, setWon] = useState(false);
  const [hints, setHints] = useState(0);
  const [reveals, setReveals] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [tries, setTries] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [score, setScore] = useState(0);
  const finishedRef = useRef(false);
  /** 复盘用：这一局每一手按一次答题记（对/错 + 用时），结算时拼成「错在哪一类」 */
  const answersRef = useRef<RecapAnswer[]>([]);
  const startRef = useRef(0);
  const streakRef = useRef(0);

  const targets = selected ? legalMoves(board, selected) : [];
  const potential = scoreDailyPuzzle({ solved: true, hints, reveals });

  useMountEffect(() => {
    finishedRef.current = false;
    const nextSeed = getGameSeed('xiangqi-daily') ?? timeSeed();
    const first = puzzleForSeed(nextSeed);
    setSeed(nextSeed);
    setBoard(parseBoard(first.board));
    setSelected(null);
    setLast(null);
    setLines([]);
    setTip('轮到红方。先点一枚红子，看看它能走哪。');
    setWon(false);
    setHints(0);
    setReveals(0);
    setHintOpen(false);
    setAnswerOpen(false);
    setTries(0);
    setScore(0);
    answersRef.current = [];
    streakRef.current = 0;
    startRef.current = nowMs();
  });

  function finish(final: number) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    pushRecentResult('xiangqi-daily', final);
    onFinish(final);
  }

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
    recordGameAction(['move', m.from.r, m.from.c, m.to.r, m.to.c]);
    setTries((n) => n + 1);
    const now = nowMs();
    const ms = startRef.current > 0 ? Math.max(0, now - startRef.current) : 0;
    startRef.current = now;
    if (!res.ok) {
      const missed: RecapAnswer = {
        q: answersRef.current.length + 1,
        ok: false,
        ms,
        streak: 0,
        tag: puzzle.tag,
      };
      answersRef.current = [...answersRef.current, missed];
      streakRef.current = 0;
      recordTagMisses('xiangqi-daily', [missed]);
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
    streakRef.current += 1;
    answersRef.current = [
      ...answersRef.current,
      {
        q: answersRef.current.length + 1,
        ok: true,
        ms,
        streak: streakRef.current,
        tag: puzzle.tag,
      },
    ];
    setSelected(null);
    setLast(m);
    if (res.solved) {
      const final = scoreDailyPuzzle({ solved: true, hints, reveals });
      setBoard(afterRed);
      setLines((ls) => [...ls, notation]);
      setWon(true);
      setScore(final);
      sfxStar();
      setTip('绝杀！' + puzzle.summary);
      const rows = answersRef.current;
      saveRecap('xiangqi-daily', buildRecap(rows));
      recordRunLog('xiangqi-daily', rows.filter((a) => a.ok).length, rows.length, final);
      finish(final);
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
    answersRef.current = [];
    streakRef.current = 0;
    startRef.current = nowMs();
    setTip('重来一遍：先点一枚红子。');
  }

  function openHint() {
    sfxClick();
    if (hintOpen) {
      setHintOpen(false);
      return;
    }
    if (hints >= XIANGQI_DAILY_MAX_HINTS) return;
    recordGameAction(['hint']);
    setHints((n) => n + 1);
    setHintOpen(true);
  }

  function openAnswer() {
    sfxClick();
    if (answerOpen) {
      setAnswerOpen(false);
      return;
    }
    if (reveals >= 1) return;
    recordGameAction(['reveal']);
    setReveals(1);
    setAnswerOpen(true);
  }

  return (
    <div
      data-testid="xiangqi-daily"
      className="flex flex-1 flex-col gap-2 rounded-3xl bg-[#1b1226] p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] ring-1 ring-white/10 sm:p-3 md:pb-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-black tracking-widest text-amber-300/80">今日一题</div>
          <div className="truncate text-sm font-black text-white">
            {puzzle.title}
            <span className="ml-1.5 text-[11px] font-bold text-white/50">{puzzle.tag}</span>
          </div>
        </div>
        <div
          data-testid="xq-daily-score"
          data-score={won ? score : potential}
          className="shrink-0 rounded-2xl bg-amber-400/15 px-3 py-1.5 text-right ring-1 ring-amber-300/40"
        >
          <div className="text-[10px] font-bold text-amber-200/70">
            {won ? '本局得分' : '解得出来可得'}
          </div>
          <div className="text-lg font-black tabular-nums text-amber-200">
            {won ? score : potential}
          </div>
        </div>
      </div>

      <XiangqiBoard
        board={board}
        selected={selected}
        targets={targets.map((m) => m.to)}
        last={last}
        onPick={pick}
        disabled={won}
        testid="xq-daily-board"
      />

      <div
        key={shakeKey}
        data-testid="xq-daily-tip"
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
          data-testid="xq-daily-moves"
          className="rounded-2xl bg-black/30 px-3 py-2 text-xs font-black tabular-nums text-white/75"
        >
          {lines.join(' · ')}
        </div>
      ) : null}

      {hintOpen ? (
        <div
          data-testid="xq-daily-hint-text"
          className="rounded-2xl bg-amber-900/50 px-3 py-2 text-sm font-bold text-amber-50 ring-1 ring-amber-300/40"
        >
          提示：{puzzle.hint}
        </div>
      ) : null}

      {answerOpen ? (
        <div
          data-testid="xq-daily-answer-text"
          className="rounded-2xl bg-rose-900/50 px-3 py-2 text-sm font-bold text-rose-50 ring-1 ring-rose-300/40"
        >
          答案：{puzzle.answer}
        </div>
      ) : null}

      {answerOpen && (puzzle.branches ?? []).length > 0 ? (
        <div data-testid="xq-daily-branches" className="flex flex-col gap-1.5">
          {(puzzle.branches ?? []).map((b, i) => (
            <div
              key={b.kind + i}
              data-testid={'xq-daily-branch-' + i}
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
          data-testid="xq-daily-hint"
          className={QUEST_BTN_GHOST + ' py-2 text-xs'}
          disabled={hints >= XIANGQI_DAILY_MAX_HINTS}
          onClick={openHint}
        >
          提示 -{XIANGQI_DAILY_HINT_COST}
        </button>
        <button
          type="button"
          data-testid="xq-daily-reveal"
          className={QUEST_BTN_GHOST + ' py-2 text-xs'}
          disabled={reveals >= 1}
          onClick={openAnswer}
        >
          看答案 -{XIANGQI_DAILY_REVEAL_COST}
        </button>
        <button
          type="button"
          data-testid="xq-daily-reset"
          className={QUEST_BTN + ' py-2 text-xs'}
          onClick={reset}
        >
          重来
        </button>
      </div>

      <div className="text-center text-[11px] font-bold text-white/50">
        走错不扣分，接着试就行 · 自己想出来满分 {XIANGQI_DAILY_BASE}
      </div>
    </div>
  );
}
