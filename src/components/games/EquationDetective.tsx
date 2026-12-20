'use client';

/**
 * 算式侦探（equation-detective）
 *
 * 一页作业本上有一串多步算式，其中有且只有一行算错了 —— 而且是从那一行起一路错下去，
 * 后面几行都照着错的结果往下算。孩子要圈出**第一处**错行：圈错少一次放大镜，
 * 圈对才会把那一行的正确结果摊开。
 *
 * 服务端权威：开局领种子 → 每次圈行 recordGameAction(['step', 行号]) →
 * 结束时按同一种子重放 game-rules/equation-detective 判分（见 game-verify.verifyEquationDetective）。
 * 刻意不使用萌可元素：这是作业本和案卷，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  EQ_BASE_SCORE,
  EQ_LEVELS,
  EQ_PERFECT_BONUS,
  EQ_STREAK_BONUS,
  EQ_WIN_MISS_BONUS,
  buildEqRun,
  normalizeEqLevel,
  type EqCase,
} from '@/lib/game-rules/equation-detective';
import { focusRounds } from '@/lib/game-focus';
import { eqTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261229;

type Phase = 'play' | 'won' | 'lost';

/** 值班侦探（固定顺序轮换，保证首帧确定） */
const SLEUTHS = ['🕵️', '👩‍🔬', '🧒', '👨‍🏫', '🐱'];

const OPENING = '一行一行验算，圈出第一处算错的地方。';

export default function EquationDetective({ onFinish, level }: Props) {
  const lv = normalizeEqLevel(level);
  const cfg = EQ_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'equation-detective',
    maxBattery: cfg.misses,
    regen: 0,
    base: EQ_BASE_SCORE,
    bonusPerStreak: EQ_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<EqCase[]>(() =>
    focusRounds(buildEqRun(PREVIEW_SEED, lv), eqTag)
  );
  const [idx, setIdx] = useState(0);
  const [misses, setMisses] = useState(cfg.misses);
  const [picked, setPicked] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const roundsRef = useRef<EqCase[]>(rounds);
  const idxRef = useRef(0);
  const missesRef = useRef(cfg.misses);
  const cleanRef = useRef(true);
  const busyRef = useRef(false);
  const popKeyRef = useRef(0);
  const shakeKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];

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
    const next = focusRounds(buildEqRun(seed, lv), eqTag);
    roundsRef.current = next;
    idxRef.current = 0;
    missesRef.current = cfg.misses;
    cleanRef.current = true;
    busyRef.current = false;
    setBusy(false);
    setRounds(next);
    setIdx(0);
    setMisses(cfg.misses);
    setPicked(null);
    setShake(null);
    setPop(null);
    setTip(OPENING);
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('equation-detective') ?? timeSeed();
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

  function nextCase() {
    busyRef.current = false;
    setBusy(false);
    const next = idxRef.current + 1;
    if (next >= roundsRef.current.length) {
      goPhase('won');
      sfxStar();
      later(() => {
        run.bonus(missesRef.current * EQ_WIN_MISS_BONUS);
        finishRun();
      }, 700);
      return;
    }
    idxRef.current = next;
    setIdx(next);
    cleanRef.current = true;
    setPicked(null);
    setShake(null);
    setTip(OPENING);
  }

  function pick(i: number) {
    if (phaseRef.current !== 'play' || busyRef.current) return;
    const cur = roundsRef.current[idxRef.current];
    if (!cur) return;
    recordGameAction(['step', i]);
    sfxClick();

    if (i === cur.wrongIndex) {
      const gain = run.answer(true, eqTag(round));
      sfxCorrect();
      bump('+' + gain);
      if (cleanRef.current) run.bonus(EQ_PERFECT_BONUS);
      setPicked(i);
      setShake(null);
      setTip('找到了！第 ' + (i + 1) + ' 行应为 ' + cur.truth + '，案卷归档。');
      busyRef.current = true;
      setBusy(true);
      later(nextCase, 900);
      return;
    }

    run.answer(false, eqTag(round));
    sfxWrong();
    vibrate();
    cleanRef.current = false;
    missesRef.current = Math.max(0, missesRef.current - 1);
    setMisses(missesRef.current);
    shakeKeyRef.current += 1;
    setShake(i);
    setTip('第 ' + (i + 1) + ' 行验算没错，再往别处看看。');
    if (missesRef.current <= 0) {
      busyRef.current = true;
      setBusy(true);
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 900);
    }
  }
  const done = phase !== 'play';

  return (
    <div
      data-testid="equation-detective"
      className="mx-auto flex w-full max-w-md flex-col gap-2 rounded-2xl p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-indigo-50 sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #2a2350, #1a1636 55%, #0e0b1e)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="flex items-center justify-between gap-1 rounded-xl bg-black/30 px-2.5 py-1.5 text-sm"
      >
        <span className="flex items-center gap-1">
          🔍
          <b data-testid="miss-count" data-count={misses} className="text-amber-300">
            {misses}
          </b>
        </span>
        <span className="flex items-center gap-1">
          🔥
          <b data-testid="streak" className="text-orange-300">
            {run.streak}
          </b>
        </span>
        <span className="flex items-center gap-1">
          📁
          <b data-testid="case-count" data-count={idx} className="text-sky-300">
            {idx}
          </b>
          <span className="text-indigo-200/70">/{rounds.length}</span>
        </span>
        <b data-testid="eq-score" className="tabular-nums text-lime-300">
          {run.score}
        </b>
      </div>

      <div className="rounded-xl bg-[#fdf8e8] px-3 py-2 text-[#2a2214] shadow-[0_3px_0_rgba(0,0,0,0.25)]">
        <p data-testid="order" className="text-sm font-bold leading-snug">
          {SLEUTHS[idx % SLEUTHS.length]} {round.orderLine}
        </p>
        <p className="mt-0.5 text-[11px] text-[#7a6a4a]">
          第 {round.id} 页 · 共 {round.lines.length} 行 · 从错的那一行起一路错下去
        </p>
      </div>

      <div
        data-testid="ledger"
        className="flex flex-col gap-1.5 rounded-xl bg-[#fdf8e8]/95 p-2 text-[#2a2214] shadow-[0_3px_0_rgba(0,0,0,0.25)]"
      >
        {round.lines.map((line, i) => {
          const isPicked = picked === i;
          return (
            <button
              key={i}
              type="button"
              data-testid={'step-' + i}
              data-index={i}
              data-wrong={isPicked ? '1' : '0'}
              disabled={done || busy}
              onClick={() => pick(i)}
              className={
                'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ' +
                (isPicked
                  ? 'border-rose-400 bg-rose-100 ring-2 ring-rose-300'
                  : 'border-[#e6dcc0] bg-white hover:border-[#c9b98c]') +
                (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out]' : '') +
                (done ? ' opacity-70' : '')
              }
            >
              <span className="flex items-center gap-2">
                <span className="w-4 text-[11px] font-bold text-[#a08b5c]">{i + 1}</span>
                <span className="text-base font-bold tabular-nums tracking-wide">{line.text}</span>
              </span>
              {isPicked ? (
                <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-black text-white">
                  应为 {round.truth}
                </span>
              ) : (
                <span className="shrink-0 text-sm opacity-40">🔍</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5">
        <p data-testid="eq-tip" className="text-xs leading-snug text-indigo-100">
          {tip}
        </p>
        {pop && (
          <span
            key={pop.key}
            className="shrink-0 text-sm font-black text-lime-300 animate-[celebratePop_0.6s_ease-out]"
          >
            {pop.text}
          </span>
        )}
      </div>

      {done && (
        <div
          data-testid="eq-result"
          className="rounded-xl bg-[#fdf8e8] px-3 py-3 text-center text-[#2a2214]"
        >
          <p className="text-base font-black">
            {phase === 'won' ? '🗂️ 案卷全都归档了！' : '⚠️ 放大镜用完了'}
          </p>
          <p className="mt-1 text-sm">
            {phase === 'won'
              ? '还剩 ' + misses + ' 次放大镜，额外 +' + misses * EQ_WIN_MISS_BONUS + ' 分。'
              : '查完了 ' + idx + ' 卷，下次先逐行验算再落笔。'}
          </p>
          <p className="mt-1 text-sm font-bold text-[#7a3f0d]">本局得分 {run.score}</p>
        </div>
      )}
    </div>
  );
}
