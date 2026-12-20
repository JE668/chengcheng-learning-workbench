'use client';

/**
 * 小数装桶厂（decimal-chain）
 *
 * 十进制装桶厂的姊妹作：订单是小数，四条传送带分别往「个位 / 十分位 / 百分位 / 千分位」送货，
 * 送一次 = 桶里多 1 个该位值的货（0.001 / 0.01 / 0.1 / 1）。桶最多装 9 个，
 * 凑到正好等于订单上那个小数这一单才算装完；送过头溢缸、桶满了卡带 —— 都少一次工头提醒。
 *
 * 内部一律用「毫」（1 = 0.001）整数算账，避免 0.1 + 0.2 的浮点误差。
 * 服务端权威：开局领种子 → 每次送料 recordGameAction(['feed', 位值]) →
 * 结束时按同一种子重放 game-rules/decimal-chain 判分（见 game-verify.verifyDecimalChain）。
 * 刻意不使用萌可元素：这是车间，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  DEC_BASE_SCORE,
  DEC_BUCKET_CAP,
  DEC_LEVELS,
  DEC_PERFECT_BONUS,
  DEC_PLACE_EMOJI,
  DEC_PLACE_LABELS,
  DEC_PLACE_NAMES,
  DEC_STREAK_BONUS,
  DEC_WIN_MISS_BONUS,
  buildDecimalRun,
  decValue,
  formatMilli,
  normalizeDecLevel,
  type DecRound,
} from '@/lib/game-rules/decimal-chain';
import { focusRounds } from '@/lib/game-focus';
import { decimalTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261227;

type Phase = 'play' | 'won' | 'lost';

/** 车间里的人（固定顺序轮换，保证首帧确定） */
const WORKERS = ['🧑‍🔬', '👩‍🔧', '👨‍🏭', '🧒', '🐻'];

const OPENING = '先看订单要多少，再挑位值对的传送带，一次送一个。';

export default function DecimalChain({ onFinish, level }: Props) {
  const lv = normalizeDecLevel(level);
  const cfg = DEC_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'decimal-chain',
    maxBattery: cfg.misses,
    regen: 0,
    base: DEC_BASE_SCORE,
    bonusPerStreak: DEC_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<DecRound[]>(() =>
    focusRounds(buildDecimalRun(PREVIEW_SEED, lv), decimalTag)
  );
  const [idx, setIdx] = useState(0);
  const [misses, setMisses] = useState(cfg.misses);
  const [filled, setFilled] = useState<number[]>([0, 0, 0, 0]);
  const [sum, setSum] = useState(0);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const roundsRef = useRef<DecRound[]>(rounds);
  const idxRef = useRef(0);
  const missesRef = useRef(cfg.misses);
  const filledRef = useRef<number[]>([0, 0, 0, 0]);
  const sumRef = useRef(0);
  const cleanRef = useRef(true);
  const busyRef = useRef(false);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const left = round.milli - sum;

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
    const next = focusRounds(buildDecimalRun(seed, lv), decimalTag);
    roundsRef.current = next;
    idxRef.current = 0;
    missesRef.current = cfg.misses;
    filledRef.current = [0, 0, 0, 0];
    sumRef.current = 0;
    cleanRef.current = true;
    busyRef.current = false;
    setBusy(false);
    setRounds(next);
    setIdx(0);
    setMisses(cfg.misses);
    setFilled([0, 0, 0, 0]);
    setSum(0);
    setShake(null);
    setPop(null);
    setTip(OPENING);
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('decimal-chain') ?? timeSeed();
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

  function nextRound() {
    busyRef.current = false;
    setBusy(false);
    const next = idxRef.current + 1;
    if (next >= roundsRef.current.length) {
      goPhase('won');
      sfxStar();
      later(() => {
        run.bonus(missesRef.current * DEC_WIN_MISS_BONUS);
        finishRun();
      }, 700);
      return;
    }
    idxRef.current = next;
    setIdx(next);
    filledRef.current = [0, 0, 0, 0];
    sumRef.current = 0;
    cleanRef.current = true;
    setFilled([0, 0, 0, 0]);
    setSum(0);
    setTip(OPENING);
  }

  function loseMiss(reason: string) {
    run.answer(false, decimalTag(round));
    sfxWrong();
    vibrate();
    cleanRef.current = false;
    missesRef.current = Math.max(0, missesRef.current - 1);
    setMisses(missesRef.current);
    setTip(reason);
    if (missesRef.current <= 0) {
      busyRef.current = true;
      setBusy(true);
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 900);
    }
  }

  function feed(place: number) {
    if (phaseRef.current !== 'play' || busyRef.current) return;
    const current = roundsRef.current[idxRef.current];
    if (!current) return;
    recordGameAction(['feed', place]);
    const name = DEC_PLACE_NAMES[place];
    if (filledRef.current[place] >= DEC_BUCKET_CAP) {
      setShake(place);
      later(() => setShake(null), 460);
      loseMiss(
        '「' + name + '」桶已经装满 ' + DEC_BUCKET_CAP + ' 个了，再送就卡带 —— 换更高位值的带试试。'
      );
      return;
    }
    const value = decValue(place);
    if (sumRef.current + value > current.milli) {
      setShake(place);
      later(() => setShake(null), 460);
      loseMiss(
        '这一下送多了：再送 ' + formatMilli(value) + ' 就超过 ' + current.text + ' 了，溢缸一次。'
      );
      return;
    }
    filledRef.current = filledRef.current.map((n, i) => (i === place ? n + 1 : n));
    sumRef.current += value;
    setFilled(filledRef.current);
    setSum(sumRef.current);
    sfxClick();
    if (sumRef.current === current.milli) {
      const gained = run.answer(true, decimalTag(round));
      sfxCorrect();
      bump('+' + gained);
      if (cleanRef.current) {
        run.bonus(DEC_PERFECT_BONUS);
        bump('+' + DEC_PERFECT_BONUS + ' 零差错');
        setTip('正好 ' + current.text + '！一单零差错，进下一单。');
      } else {
        setTip('正好 ' + current.text + '！这一单装完了，进下一单。');
      }
      busyRef.current = true;
      setBusy(true);
      later(nextRound, 900);
      return;
    }
    setTip(
      '这一趟 +' +
        formatMilli(value) +
        '，还差 ' +
        formatMilli(current.milli - sumRef.current) +
        '。'
    );
  }

  const done = phase !== 'play';
  return (
    <div
      data-testid="decimal-chain"
      className="mx-auto flex w-full max-w-md flex-col gap-2 rounded-2xl p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-teal-50 sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #1f4a46, #14302e 55%, #0a1a19)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="flex items-center justify-between gap-1 rounded-xl bg-black/30 px-2.5 py-1.5 text-sm"
      >
        <span className="flex items-center gap-1">
          🔔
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
          📦
          <b data-testid="order-count" data-count={idx} className="text-sky-300">
            {idx}
          </b>
          <span className="text-teal-200/70">/{rounds.length}</span>
        </span>
        <b data-testid="dec-score" className="tabular-nums text-lime-300">
          {run.score}
        </b>
      </div>

      <div className="rounded-xl bg-[#f4fdfb] px-3 py-2 text-[#12302c]">
        <p data-testid="order" className="text-sm font-bold leading-snug">
          {WORKERS[idx % WORKERS.length]} {round.orderLine}
        </p>
        <p
          data-testid="load"
          data-loaded={sum}
          data-target={round.milli}
          className="mt-1 text-xs text-[#4b6f68]"
        >
          已装 <b className="text-[#0f766e]">{formatMilli(sum)}</b> / {round.text} · 还差{' '}
          <b className="text-[#0f766e]">{formatMilli(left)}</b>
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[3, 2, 1, 0].map((place) => (
          <div
            key={place}
            data-testid={'bucket-' + place}
            data-count={filled[place]}
            data-cap={DEC_BUCKET_CAP}
            data-label={DEC_PLACE_LABELS[place]}
            className={
              'flex flex-col items-center gap-1 rounded-lg border px-1 py-2 ' +
              (filled[place] >= DEC_BUCKET_CAP
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-teal-500/50 bg-teal-900/40')
            }
          >
            <span className="text-lg leading-none">{DEC_PLACE_EMOJI[place]}</span>
            <span className="text-[10px] text-teal-200/80">{DEC_PLACE_LABELS[place]}</span>
            <b className="text-base tabular-nums text-teal-50">{filled[place]}</b>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[3, 2, 1, 0].map((place) => (
          <button
            key={place}
            type="button"
            data-testid={'belt-' + place}
            data-mult={decValue(place)}
            data-label={DEC_PLACE_LABELS[place]}
            disabled={done || busy}
            onClick={() => feed(place)}
            className={
              'flex h-16 flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#7fd6c1] to-[#3f9d86] text-[#0a2a24] shadow-[0_3px_0_#1f5c4e] transition active:translate-y-[2px] active:shadow-[0_1px_0_#1f5c4e] ' +
              (shake === place ? 'animate-[mokoShake_0.4s_ease-in-out]' : '') +
              (done ? ' opacity-60' : '')
            }
          >
            <span className="text-sm font-black">×{DEC_PLACE_LABELS[place]}</span>
            <span className="text-[10px] font-semibold">{DEC_PLACE_NAMES[place]}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5">
        <p data-testid="dec-tip" className="text-xs leading-snug text-teal-100">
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
          data-testid="dec-result"
          className="rounded-xl bg-[#f4fdfb] px-3 py-3 text-center text-[#12302c]"
        >
          <p className="text-base font-black">
            {phase === 'won' ? '🏭 今天的订单全装完了！' : '⚠️ 工头提醒用完了'}
          </p>
          <p className="mt-1 text-sm">
            {phase === 'won'
              ? '还剩 ' + misses + ' 次提醒，额外 +' + misses * DEC_WIN_MISS_BONUS + ' 分。'
              : '装完了 ' + idx + ' 单，下次先算好位值再送料。'}
          </p>
          <p className="mt-1 text-sm font-bold text-[#0f766e]">本局得分 {run.score}</p>
        </div>
      )}
    </div>
  );
}
