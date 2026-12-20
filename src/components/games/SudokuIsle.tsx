'use client';

/**
 * 数独小岛（sudoku-isle）
 *
 * 海潮把岛上的方格冲乱了：每一行、每一列、每一宫都要凑齐 1..size，且不能重复。
 * 点一个空格 → 选一个数字；放错就少一次潮汐（机会），放对格子就钉住。
 *
 * 服务端权威：开局领种子 → 每落一子 recordGameAction(['cell', row, col, value]) →
 * 结束时服务端按同一种子重放 game-rules/sudoku-isle 判分（见 game-verify.verifySudokuIsle）。
 * 刻意不使用萌可元素：这是孩子自己勘探的一座岛。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  SUDOKU_BASE_SCORE,
  SUDOKU_LEVELS,
  SUDOKU_PERFECT_BONUS,
  SUDOKU_STREAK_BONUS,
  SUDOKU_WIN_MISTAKE_BONUS,
  buildSudokuPuzzle,
  normalizeSudokuLevel,
  sudokuBox,
  type SudokuPuzzle,
} from '@/lib/game-rules/sudoku-isle';
import { sudokuCellTag } from '@/lib/game-rules/miss-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261222;

type Phase = 'solve' | 'won' | 'lost';

/** 装饰：岛上的小生物（固定值，保证首帧确定） */
const LIFE = ['🐚', '🦀', '⭐', '🐠'];

export default function SudokuIsle({ onFinish, level }: Props) {
  const lv = normalizeSudokuLevel(level);
  const cfg = SUDOKU_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'sudoku-isle',
    maxBattery: cfg.mistakes,
    regen: 0,
    base: SUDOKU_BASE_SCORE,
    bonusPerStreak: SUDOKU_STREAK_BONUS,
    onFinish,
  });

  const [puzzle, setPuzzle] = useState<SudokuPuzzle>(() => buildSudokuPuzzle(PREVIEW_SEED, lv));
  const [filled, setFilled] = useState<Record<number, number>>({});
  const [selected, setSelected] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(cfg.mistakes);
  const [phase, setPhase] = useState<Phase>('solve');
  const [tip, setTip] = useState('先点一个空格，再从下面的数字里挑一个放进去。');
  const [shake, setShake] = useState<number | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('solve');
  const puzzleRef = useRef<SudokuPuzzle>(puzzle);
  const filledRef = useRef<Record<number, number>>({});
  const selectedRef = useRef<number | null>(null);
  const mistakesRef = useRef(cfg.mistakes);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const size = puzzle.size;
  const totalBlanks = puzzle.blanks.length;
  const filledCount = Object.keys(filled).length;

  function goPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }

  function vibrate() {
    try {
      navigator.vibrate?.([40, 40, 40]);
    } catch {
      /* 部分浏览器不支持震动，忽略 */
    }
  }

  function bump(text: string) {
    popKeyRef.current += 1;
    setPop({ key: popKeyRef.current, text });
  }

  function resetGame(seed: number) {
    const next = buildSudokuPuzzle(seed, lv);
    puzzleRef.current = next;
    filledRef.current = {};
    selectedRef.current = null;
    mistakesRef.current = cfg.mistakes;
    perfectRef.current = true;
    setPuzzle(next);
    setFilled({});
    setSelected(null);
    setMistakes(cfg.mistakes);
    setShake(null);
    setPop(null);
    setTip('先点一个空格，再从下面的数字里挑一个放进去。');
    goPhase('solve');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('sudoku-isle') ?? timeSeed();
    resetGame(seed);
    run.reset();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  });

  function finishRun() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.finish();
  }

  function pick(idx: number) {
    if (phaseRef.current !== 'solve') return;
    const p = puzzleRef.current;
    if (p.given[idx] !== 0 || filledRef.current[idx] !== undefined) return;
    sfxClick();
    selectedRef.current = idx;
    setSelected(idx);
    const row = Math.floor(idx / p.size);
    const col = idx % p.size;
    setTip('第 ' + (row + 1) + ' 行第 ' + (col + 1) + ' 列：选一个数字放进去。');
  }

  function place(value: number) {
    if (phaseRef.current !== 'solve') return;
    const idx = selectedRef.current;
    if (idx === null) {
      setTip('先点一个空格，再选数字。');
      return;
    }
    const p = puzzleRef.current;
    const row = Math.floor(idx / p.size);
    const col = idx % p.size;
    recordGameAction(['cell', row, col, value]);
    if (p.solution[idx] !== value) {
      // 失误点维度：填错的是哪一宫
      run.answer(false, sudokuCellTag(row, col, p.size, p.boxRows, p.boxCols));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      mistakesRef.current = Math.max(0, mistakesRef.current - 1);
      setMistakes(mistakesRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip('这一格不是 ' + value + '。再看看同一行、同一列和同一宫里的数字。');
      if (mistakesRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true);
    sfxCorrect();
    bump('+' + gained);
    filledRef.current = { ...filledRef.current, [idx]: value };
    setFilled(filledRef.current);
    selectedRef.current = null;
    setSelected(null);
    if (Object.keys(filledRef.current).length >= p.blanks.length) {
      sfxStar();
      if (perfectRef.current) {
        run.bonus(SUDOKU_PERFECT_BONUS);
        bump('+' + SUDOKU_PERFECT_BONUS + ' 一次没错');
      }
      goPhase('won');
      later(() => {
        run.bonus(mistakesRef.current * SUDOKU_WIN_MISTAKE_BONUS);
        finishRun();
      }, 800);
      return;
    }
    setTip(
      '放对了，钉住这一格。还剩 ' +
        (p.blanks.length - Object.keys(filledRef.current).length) +
        ' 个空格。'
    );
  }

  const selRow = selected === null ? -1 : Math.floor(selected / size);
  const selCol = selected === null ? -1 : selected % size;
  const selBox = selected === null ? -1 : sudokuBox(puzzle, selRow, selCol);

  return (
    <div
      data-testid="sudoku-isle"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0e3b52] text-sky-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#1d6f8c_0%,#12475f_45%,#0a2536_100%)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-sky-300/15 px-2 py-0.5 text-[10px] font-black text-sky-100 ring-1 ring-sky-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="mistake-count"
              data-count={mistakes}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.mistakes }, (_, i) => (
                <span key={i} className={i < mistakes ? '' : 'opacity-25 grayscale'}>
                  🐚
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {mistakes}/{cfg.mistakes}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="cell-progress" data-count={filledCount} className="tabular-nums">
              {filledCount}/{totalBlanks}
            </span>
            <span
              data-testid="sudoku-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-300/15 px-2.5 py-1 text-sm font-black text-sky-100"
            >
              <span aria-hidden>🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-sky-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="order"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#fff6e2] px-3 py-2 text-[#2a3b45] shadow-[0_4px_0_rgba(0,0,0,0.25)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            🏝️
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#8a6a3a]">
              island
            </p>
            <p className="text-[12.5px] font-bold leading-snug">{puzzle.orderLine}</p>
          </div>
          <span aria-hidden className="flex shrink-0 items-center gap-0.5 text-sm opacity-70">
            {LIFE.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </span>
        </div>

        <div
          data-testid="board"
          className="mx-auto grid gap-[3px] rounded-3xl bg-[#0a2536] p-2 ring-1 ring-white/10"
          style={{ gridTemplateColumns: 'repeat(' + size + ', minmax(0, 1fr))' }}
        >
          {Array.from({ length: size * size }, (_, idx) => {
            const row = Math.floor(idx / size);
            const col = idx % size;
            const given = puzzle.given[idx];
            const value = given !== 0 ? given : filled[idx];
            const isGiven = given !== 0;
            const isSelected = selected === idx;
            const sameRow = selRow >= 0 && row === selRow;
            const sameCol = selCol >= 0 && col === selCol;
            const sameBox = selBox >= 0 && sudokuBox(puzzle, row, col) === selBox;
            const hinted = sameRow || sameCol || sameBox;
            const base = isGiven ? 'bg-[#e8cfa0] text-[#7a5327]' : 'bg-[#fff6e2] text-[#0e3b52]';
            return (
              <button
                key={idx}
                type="button"
                data-testid={'cell-r' + row + 'c' + col}
                data-given={isGiven ? '1' : '0'}
                data-value={value ?? 0}
                disabled={isGiven || phase !== 'solve'}
                onClick={() => pick(idx)}
                className={
                  'flex aspect-square items-center justify-center rounded-lg text-lg font-black transition sm:text-xl ' +
                  base +
                  (isSelected ? ' ring-2 ring-[#ff8a5c]' : '') +
                  (!isSelected && hinted ? ' ring-1 ring-[#ffb08c]/60' : '') +
                  (shake === idx ? ' animate-[mokoShake_0.4s_ease-in-out]' : '') +
                  (value === undefined ? ' text-transparent' : '')
                }
              >
                {value ?? '·'}
              </button>
            );
          })}
        </div>

        <div
          data-testid="pad"
          className="mt-2 grid gap-1.5 rounded-2xl bg-black/25 p-2 ring-1 ring-white/10"
          style={{ gridTemplateColumns: 'repeat(' + size + ', minmax(0, 1fr))' }}
        >
          {Array.from({ length: size }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              data-testid={'pad-' + n}
              disabled={phase !== 'solve'}
              onClick={() => place(n)}
              className="h-10 rounded-lg bg-gradient-to-b from-[#ffe3c2] to-[#f2b47a] text-lg font-black text-[#4a2a12] shadow-[0_3px_0_#a2622a] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd9a0]"
            >
              {n}
            </button>
          ))}
        </div>

        <p
          data-testid="sudoku-tip"
          className="mt-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-sky-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'solve' ? null : (
        <div
          data-testid="sudoku-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e2] p-5 text-center text-[#2a3b45] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🏝️' : '🌊'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '小岛复原啦！' : '海浪又冲回来了'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#8a6a3a]">
              {phase === 'won'
                ? '填满 ' + totalBlanks + ' 个空格，还剩 ' + mistakes + ' 次潮汐。'
                : '潮汐用完了，先把这盘的线索记住，下一盘会快很多。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#a2622a]">
              {phase === 'won'
                ? '剩余潮汐奖励 +' + mistakes * SUDOKU_WIN_MISTAKE_BONUS
                : '一格一格看：先找只剩一个数字的行、列或宫。'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
