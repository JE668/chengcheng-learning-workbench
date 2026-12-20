'use client';

/**
 * 十进制装桶厂（production-chain）
 *
 * 每一单是一个目标数：四条传送带分别往「个 / 十 / 百 / 千」四个桶送货，
 * 送一次 = 桶里多 1 个该位值的货。桶最多装 9 个，凑到正好等于目标数这一单才算装完；
 * 送过头会溢缸、桶满了还送会卡带 —— 都少一次工头提醒。
 *
 * 服务端权威：开局领种子 → 每次送料 recordGameAction(['feed', 位值]) →
 * 结束时服务端按同一种子重放 game-rules/production-chain 判分（见 game-verify.verifyProductionChain）。
 * 刻意不使用萌可元素：这是工厂车间，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  CHAIN_BASE_SCORE,
  CHAIN_BUCKET_CAP,
  CHAIN_LEVELS,
  CHAIN_PERFECT_BONUS,
  CHAIN_PLACE_EMOJI,
  CHAIN_PLACE_NAMES,
  CHAIN_STREAK_BONUS,
  CHAIN_WIN_MISS_BONUS,
  buildChainRun,
  chainValue,
  normalizeChainLevel,
  type ChainRound,
} from '@/lib/game-rules/production-chain';
import { focusRounds } from '@/lib/game-focus';
import { placeTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261226;

type Phase = 'play' | 'won' | 'lost';

/** 车间里的工人（固定顺序轮换，保证首帧确定） */
const WORKERS = ['🧑‍🏭', '👷', '👨‍🔧', '👩‍🔧', '🐻'];

export default function ProductionChain({ onFinish, level }: Props) {
  const lv = normalizeChainLevel(level);
  const cfg = CHAIN_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'production-chain',
    maxBattery: cfg.misses,
    regen: 0,
    base: CHAIN_BASE_SCORE,
    bonusPerStreak: CHAIN_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ChainRound[]>(() =>
    focusRounds(buildChainRun(PREVIEW_SEED, lv), placeTag)
  );
  const [idx, setIdx] = useState(0);
  const [misses, setMisses] = useState(cfg.misses);
  const [filled, setFilled] = useState<number[]>([0, 0, 0, 0]);
  const [sum, setSum] = useState(0);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('先看订单要多少，再挑位值对的传送带，一次送一个。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const roundsRef = useRef<ChainRound[]>(rounds);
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
  const left = round.target - sum;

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
    const next = focusRounds(buildChainRun(seed, lv), placeTag);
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
    setTip('先看订单要多少，再挑位值对的传送带，一次送一个。');
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('production-chain') ?? timeSeed();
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
        run.bonus(missesRef.current * CHAIN_WIN_MISS_BONUS);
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
  }

  function loseMiss(reason: string) {
    run.answer(false, placeTag(round));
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
    const name = CHAIN_PLACE_NAMES[place];
    if (filledRef.current[place] >= CHAIN_BUCKET_CAP) {
      setShake(place);
      later(() => setShake(null), 460);
      loseMiss(
        '「' +
          name +
          '」桶已经装满 ' +
          CHAIN_BUCKET_CAP +
          ' 个了，再送就卡带 —— 换更高的位值带试试。'
      );
      return;
    }
    const value = chainValue(place);
    if (sumRef.current + value > current.target) {
      setShake(place);
      later(() => setShake(null), 460);
      loseMiss('这一下送多了：再送 ' + value + ' 就超过 ' + current.target + ' 了，溢缸一次。');
      return;
    }
    filledRef.current = filledRef.current.map((n, i) => (i === place ? n + 1 : n));
    sumRef.current += value;
    setFilled(filledRef.current);
    setSum(sumRef.current);
    sfxClick();
    if (sumRef.current === current.target) {
      const gained = run.answer(true, placeTag(round));
      sfxCorrect();
      bump('+' + gained);
      if (cleanRef.current) {
        run.bonus(CHAIN_PERFECT_BONUS);
        bump('+' + CHAIN_PERFECT_BONUS + ' 零差错');
        setTip('正好 ' + current.target + '！一单零差错，进下一单。');
      } else {
        setTip('正好 ' + current.target + '！这一单装完了，进下一单。');
      }
      busyRef.current = true;
      setBusy(true);
      later(nextRound, 900);
      return;
    }
    setTip('这一趟 +' + value + '，还差 ' + (current.target - sumRef.current) + '。');
  }
  const done = phase !== 'play';

  return (
    <div
      data-testid="production-chain"
      className="mx-auto flex w-full max-w-md flex-col gap-2 rounded-2xl p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-slate-100 sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #2a415c, #18263a 55%, #0e1622)',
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
          <span className="text-slate-400">/{rounds.length}</span>
        </span>
        <b data-testid="chain-score" className="tabular-nums text-lime-300">
          {run.score}
        </b>
      </div>

      <div className="rounded-xl bg-[#fdf3dd] px-3 py-2 text-[#2a1c10]">
        <p data-testid="order" className="text-sm font-bold leading-snug">
          {WORKERS[idx % WORKERS.length]} {round.orderLine}
        </p>
        <p
          data-testid="load"
          data-loaded={sum}
          data-target={round.target}
          className="mt-1 text-xs text-[#7a5a34]"
        >
          已装 <b className="text-[#a35b12]">{sum}</b> / {round.target} · 还差{' '}
          <b className="text-[#a35b12]">{left}</b>
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[3, 2, 1, 0].map((place) => (
          <div
            key={place}
            data-testid={'bucket-' + place}
            data-count={filled[place]}
            data-cap={CHAIN_BUCKET_CAP}
            className={
              'flex flex-col items-center gap-1 rounded-lg border px-1 py-2 ' +
              (filled[place] >= CHAIN_BUCKET_CAP
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-slate-500/60 bg-slate-700/40')
            }
          >
            <span className="text-lg leading-none">{CHAIN_PLACE_EMOJI[place]}</span>
            <span className="text-[10px] text-slate-300">{CHAIN_PLACE_NAMES[place]}</span>
            <b className="text-base tabular-nums text-slate-100">{filled[place]}</b>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[3, 2, 1, 0].map((place) => (
          <button
            key={place}
            type="button"
            data-testid={'belt-' + place}
            data-mult={chainValue(place)}
            disabled={done || busy}
            onClick={() => feed(place)}
            className={
              'flex h-16 flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#f6a04d] to-[#c86a1c] text-[#3a1f06] shadow-[0_3px_0_#8a4510] transition active:translate-y-[2px] active:shadow-[0_1px_0_#8a4510] ' +
              (shake === place ? 'animate-[mokoShake_0.4s_ease-in-out]' : '') +
              (done ? ' opacity-60' : '')
            }
          >
            <span className="text-sm font-black">×{chainValue(place)}</span>
            <span className="text-[10px] font-semibold">{CHAIN_PLACE_NAMES[place]}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5">
        <p data-testid="chain-tip" className="text-xs leading-snug text-slate-200">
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
          data-testid="chain-result"
          className="rounded-xl bg-[#fdf3dd] px-3 py-3 text-center text-[#2a1c10]"
        >
          <p className="text-base font-black">
            {phase === 'won' ? '🏭 今天的订单全装完了！' : '⚠️ 工头提醒用完了'}
          </p>
          <p className="mt-1 text-sm">
            {phase === 'won'
              ? '还剩 ' + misses + ' 次提醒，额外 +' + misses * CHAIN_WIN_MISS_BONUS + ' 分。'
              : '装完了 ' + idx + ' 单，下次先算好位值再送料。'}
          </p>
          <p className="mt-1 text-sm font-bold text-[#a35b12]">本局得分 {run.score}</p>
        </div>
      )}
    </div>
  );
}
