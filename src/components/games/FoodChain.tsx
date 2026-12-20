'use client';

/**
 * 草原食物链（food-chain）
 *
 * 提示卡只给起点和终点，中间的每一环要孩子按「谁吃谁」接上去。
 * 接错一环就断链、废一格能量，链条原地重接（那张卡还能再用）。
 *
 * 服务端权威：开局领种子 → 每接一环 recordGameAction(['eat', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/food-chain 判分（见 game-verify.verifyFoodChain）。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  CHAIN_BASE_SCORE,
  CHAIN_LEVELS,
  CHAIN_PERFECT_BONUS,
  CHAIN_STREAK_BONUS,
  CHAIN_WIN_ENERGY_BONUS,
  buildChainRun,
  chainStep,
  normalizeChainLevel,
  type ChainRound,
} from '@/lib/game-rules/food-chain';
import { focusRounds } from '@/lib/game-focus';
import { foodTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261223;

type Phase = 'feed' | 'won' | 'lost';

/** 草地上的固定景物（保证首帧确定） */
const SCENE = ['🌾', '🌳', '☁️', '🪨'];

const START_TIP = '从起点出发，把中间的生物一环一环接上去：谁吃谁，链条就不能断。';

export default function FoodChain({ onFinish, level }: Props) {
  const lv = normalizeChainLevel(level);
  const cfg = CHAIN_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'food-chain',
    maxBattery: cfg.energy,
    regen: 0,
    base: CHAIN_BASE_SCORE,
    bonusPerStreak: CHAIN_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ChainRound[]>(() =>
    focusRounds(buildChainRun(PREVIEW_SEED, lv), foodTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [pos, setPos] = useState(1);
  const [used, setUsed] = useState<number[]>([]);
  const [energy, setEnergy] = useState(cfg.energy);
  const [phase, setPhase] = useState<Phase>('feed');
  const [feeding, setFeeding] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [eco, setEco] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('feed');
  const roundsRef = useRef<ChainRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const posRef = useRef(1);
  const usedRef = useRef<number[]>([]);
  const energyRef = useRef(cfg.energy);
  const feedingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const steps = round ? round.chain.steps : [];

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
    const next = focusRounds(buildChainRun(seed, lv), foodTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    posRef.current = 1;
    usedRef.current = [];
    energyRef.current = cfg.energy;
    feedingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPos(1);
    setUsed([]);
    setEnergy(cfg.energy);
    setFeeding(false);
    setShake(null);
    setPop(null);
    setEco(null);
    setTip(START_TIP);
    goPhase('feed');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('food-chain') ?? timeSeed();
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

  function place(idx: number) {
    if (phaseRef.current !== 'feed' || feedingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (usedRef.current.includes(idx)) return;
    const picked = current.rack[idx];
    if (picked === undefined) return;
    const want = current.chain.steps[posRef.current];
    recordGameAction(['eat', idx]);
    if (!want || picked !== want.id) {
      const name = chainStep(picked).name;
      const prev = current.chain.steps[Math.max(0, posRef.current - 1)];
      run.answer(false, foodTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      energyRef.current = Math.max(0, energyRef.current - 1);
      setEnergy(energyRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '「' + name + '」接在这里就断链了，废一格能量。想想谁会吃上一环的「' + prev.name + '」。'
      );
      if (energyRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, foodTag(round));
    sfxCorrect();
    bump('+' + gained);
    usedRef.current = usedRef.current.concat([idx]);
    setUsed(usedRef.current);
    posRef.current += 1;
    setPos(posRef.current);
    if (posRef.current < current.chain.steps.length) {
      setTip('「' + want.name + '」接上了，再找下一环。');
      return;
    }
    // 整条链接通
    sfxStar();
    feedingRef.current = true;
    setFeeding(true);
    setEco(current.chain.zh);
    if (perfectRef.current) {
      run.bonus(CHAIN_PERFECT_BONUS);
      bump('+' + CHAIN_PERFECT_BONUS + ' 完美');
      setTip('整条食物链接通，而且一次都没断！');
    } else {
      setTip('整条食物链接通了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(energyRef.current * CHAIN_WIN_ENERGY_BONUS);
        finishRun();
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    posRef.current = 1;
    usedRef.current = [];
    later(() => {
      setRoundIdx(roundIdxRef.current);
      setPos(1);
      setUsed([]);
      feedingRef.current = false;
      perfectRef.current = true;
      setFeeding(false);
      setShake(null);
      setEco(null);
      setTip('新的提示卡来了，先看起点和终点。');
    }, 800);
  }

  return (
    <div
      data-testid="food-chain"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0f2418] text-emerald-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#3f7a3a_0%,#1f4a2c_48%,#0f2418_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(180,255,160,0.16),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-300/15 px-2 py-0.5 text-[10px] font-black text-emerald-100 ring-1 ring-emerald-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="energy-count"
              data-count={energy}
              className="flex items-center gap-0.5 text-[11px] font-black text-emerald-100/90"
            >
              {Array.from({ length: cfg.energy }, (_, i) => (
                <span key={i} className={i < energy ? '' : 'opacity-25 grayscale'}>
                  ⚡
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {energy}/{cfg.energy}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="chain-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="chain-score"
              className="relative flex items-center gap-1 rounded-full bg-emerald-300/15 px-2.5 py-1 text-sm font-black text-emerald-100"
            >
              <span aria-hidden>🌱</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-lime-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        {/* ── 提示卡 ───────────────────────────────────── */}
        <div
          data-testid="hint"
          className={
            'mb-2 rounded-2xl bg-[#f4f1d6] px-3 py-2 text-[#243a1c] shadow-[0_3px_0_#7a6a34]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#6a7a3a]">
            {SCENE[roundIdx % SCENE.length]} 第 {Math.min(roundIdx + 1, rounds.length)} 张提示卡
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 链条槽位 ─────────────────────────────────── */}
        <div
          data-testid="chain-track"
          className="mb-2 rounded-2xl bg-black/30 px-2 py-2 ring-1 ring-white/10"
        >
          <div className="flex flex-wrap items-center justify-center gap-1">
            {steps.map((step, i) => {
              const filled = pos > i;
              const last = i === steps.length - 1;
              return (
                <div key={step.id} className="flex items-center gap-1">
                  {i > 0 ? (
                    <span aria-hidden className="text-sm font-black text-emerald-100/40">
                      ›
                    </span>
                  ) : null}
                  <div
                    data-testid={'slot-' + i}
                    data-filled={filled ? 1 : 0}
                    className={
                      'flex h-16 w-14 flex-col items-center justify-center rounded-xl border-2 border-dashed ' +
                      (filled
                        ? 'border-lime-300/70 bg-gradient-to-b from-[#f7f3d0] to-[#d8e2a0] text-[#243a1c] shadow-[0_3px_0_#6a7a34]'
                        : last
                          ? 'border-amber-300/70 bg-amber-200/10 text-amber-100/70'
                          : 'border-emerald-200/30 bg-white/5 text-emerald-100/40')
                    }
                  >
                    <span className="text-2xl leading-none">{filled ? step.emoji : '？'}</span>
                    <span className="mt-0.5 px-0.5 text-[9px] font-bold leading-tight">
                      {filled ? step.name : last ? '终点' : '中间'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {eco ? (
          <p
            data-testid="eco-note"
            className="mb-2 rounded-2xl bg-lime-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-lime-100 ring-1 ring-lime-200/30"
          >
            🌍 {eco}
          </p>
        ) : null}

        {/* ── 生物卡 ───────────────────────────────────── */}
        <div data-testid="rack" className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(round ? round.rack : []).map((id, i) => {
            const step = chainStep(id);
            const done = used.includes(i);
            const bad = shake === i;
            return (
              <button
                key={i}
                type="button"
                data-testid={'tile-' + i}
                data-step={id}
                data-used={done ? 1 : 0}
                disabled={done || phase !== 'feed' || feeding}
                onClick={() => place(i)}
                className={
                  'tap flex h-16 flex-col items-center justify-center rounded-xl px-1 shadow-[0_3px_0_#5a6a2c] transition-all ' +
                  (done
                    ? 'bg-white/10 text-white/25 shadow-none'
                    : bad
                      ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                      : 'bg-gradient-to-b from-[#f7f3d0] to-[#d8e2a0] text-[#243a1c] active:translate-y-0.5')
                }
              >
                <span className="text-2xl leading-none">{step.emoji}</span>
                <span className="mt-0.5 text-[10px] font-black leading-tight">{step.name}</span>
              </button>
            );
          })}
        </div>

        <p
          data-testid="chain-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-emerald-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'feed' && (
          <div
            data-testid="chain-result"
            className="mt-2 rounded-2xl bg-[#f4f1d6] px-4 py-3 text-center text-[#243a1c] shadow-[0_4px_0_#7a6a34]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 生态恢复！' : '⚡ 能量用完了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#6a7a3a]">
              {phase === 'won'
                ? '草原上的食物链全部接通，草原恢复了平衡。'
                : '断链太多次，护林员要休息一下再来。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>
    </div>
  );
}
