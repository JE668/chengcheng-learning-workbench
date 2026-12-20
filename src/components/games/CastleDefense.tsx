'use client';

/**
 * 口算守城（castle-defense）
 *
 * 怪物一波一波往城门走，每波身上挂一道口算题：答对 = 一炮轰回去；答错 = 撞破一段城墙。
 * 城墙全破就守不住，撑到最后按剩下的城墙结算。
 *
 * 服务端权威：开局领种子 → 每次开炮 recordGameAction(['shot', 炮位下标]) →
 * 结束时服务端按同一种子重放 game-rules/castle-defense 判分（见 game-verify.verifyCastleDefense）。
 * 刻意不使用萌可元素：这是夜里的城墙，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  DEFENSE_BASE_SCORE,
  DEFENSE_LEVELS,
  DEFENSE_PERFECT_BONUS,
  DEFENSE_STREAK_BONUS,
  DEFENSE_WIN_WALL_BONUS,
  buildDefenseRun,
  normalizeDefenseLevel,
  type DefenseWave,
  defenseTag,
} from '@/lib/game-rules/castle-defense';
import { readFocusTag } from '@/lib/game-focus';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261228;

type Phase = 'play' | 'won' | 'lost';

const OPENING = '看清题面，点对的炮位，怪物就冲不进来。';

export default function CastleDefense({ onFinish, level }: Props) {
  const lv = normalizeDefenseLevel(level);
  const cfg = DEFENSE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'castle-defense',
    maxBattery: cfg.walls,
    regen: 0,
    base: DEFENSE_BASE_SCORE,
    bonusPerStreak: DEFENSE_STREAK_BONUS,
    onFinish,
  });

  const [waves, setWaves] = useState<DefenseWave[]>(() =>
    buildDefenseRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [idx, setIdx] = useState(0);
  const [walls, setWalls] = useState(cfg.walls);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const idxRef = useRef(0);
  const wallsRef = useRef(cfg.walls);
  const wavesRef = useRef<DefenseWave[]>(waves);
  const cleanRef = useRef(true);
  const busyRef = useRef(false);
  const popKeyRef = useRef(0);
  const shakeKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const wave = waves[Math.min(idx, waves.length - 1)];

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
    const next = buildDefenseRun(seed, lv, readFocusTag());
    wavesRef.current = next;
    idxRef.current = 0;
    wallsRef.current = cfg.walls;
    cleanRef.current = true;
    busyRef.current = false;
    setBusy(false);
    setWaves(next);
    setIdx(0);
    setWalls(cfg.walls);
    setShake(null);
    setPop(null);
    setTip(OPENING);
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('castle-defense') ?? timeSeed();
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

  function nextWave() {
    busyRef.current = false;
    setBusy(false);
    const next = idxRef.current + 1;
    idxRef.current = next;
    setIdx(next);
    if (next >= wavesRef.current.length) {
      const perfect = cleanRef.current ? DEFENSE_PERFECT_BONUS : 0;
      run.bonus(perfect + wallsRef.current * DEFENSE_WIN_WALL_BONUS);
      goPhase('won');
      sfxStar();
      setTip('城门守住了！');
      later(finishRun, 700);
      return;
    }
    setTip(OPENING);
  }

  function shot(i: number) {
    if (phaseRef.current !== 'play' || busyRef.current) return;
    const w = wavesRef.current[idxRef.current];
    if (!w) return;
    const ok = i === w.question.answerIndex;
    recordGameAction(['shot', i]);
    sfxClick();
    busyRef.current = true;
    setBusy(true);
    if (ok) {
      const gained = run.answer(true, defenseTag(w.question));
      sfxCorrect();
      bump('+' + gained);
      setTip('轰回去了！第 ' + w.id + ' 波挡下。');
      later(nextWave, 700);
      return;
    }
    run.answer(false, defenseTag(w.question));
    cleanRef.current = false;
    sfxWrong();
    vibrate();
    const left = wallsRef.current - 1;
    wallsRef.current = left;
    setWalls(left);
    shakeKeyRef.current += 1;
    setShake(shakeKeyRef.current);
    later(() => setShake(null), 460);
    if (left <= 0) {
      setTip('城墙全被撞破了……');
      goPhase('lost');
      later(finishRun, 900);
      return;
    }
    setTip('算错了！怪物撞破一段城墙，还剩 ' + left + ' 段。');
    later(nextWave, 900);
  }

  const done = phase !== 'play';
  const q = wave.question;

  return (
    <div
      data-testid="castle-defense"
      className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-3xl bg-[#141021] p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-white sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #2c2450, #1a1530 55%, #0d0a18)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-white/5 px-3 py-2 text-sm"
      >
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🧱</span>
          <span data-testid="wall-count" data-count={walls} className="font-bold">
            {walls}
          </span>
          <span className="text-white/60">/{cfg.walls}</span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🔥</span>
          <span data-testid="streak" className="font-bold">
            {run.streak}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🌊</span>
          <span data-testid="wave-count" data-count={idx} className="font-bold">
            {idx}/{waves.length}
          </span>
        </span>
        <span data-testid="defense-score" className="font-bold text-emerald-300">
          {run.score}
        </span>
      </div>

      <div className="mb-2 rounded-2xl bg-[#fdf3dd] px-3 py-2 text-[#2a1c10]">
        <div data-testid="order" className="text-sm font-semibold leading-snug sm:text-base">
          {wave.orderLine}
        </div>
      </div>

      <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-white/5 px-3 py-2">
        <span
          data-testid="monster"
          data-distance={wave.distance}
          className="text-3xl leading-none sm:text-4xl"
        >
          {wave.monster}
        </span>
        <span className="flex flex-1 items-center gap-1 text-white/30">
          {Array.from({ length: Math.min(6, Math.max(1, wave.distance)) }, (_, k) => (
            <span
              key={k}
              className={
                'h-1.5 flex-1 rounded-full ' +
                (k < Math.min(6, Math.max(1, wave.distance)) - 1 ? 'bg-white/25' : 'bg-rose-400/80')
              }
            />
          ))}
        </span>
        <span className="text-2xl leading-none sm:text-3xl" aria-hidden="true">
          🏯
        </span>
      </div>

      <div
        data-testid="question"
        className={
          'mb-2 rounded-2xl bg-[#1f1a33] px-3 py-4 text-center text-3xl font-black tracking-wide sm:text-4xl ' +
          (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
        }
      >
        {q.text}
      </div>

      <div data-testid="turret-grid" className="grid grid-cols-2 gap-2 sm:gap-3">
        {q.options.map((value, i) => (
          <button
            key={i}
            type="button"
            data-testid={'turret-' + i}
            data-value={value}
            disabled={done || busy}
            onClick={() => shot(i)}
            className="flex h-16 items-center justify-center gap-1 rounded-2xl bg-gradient-to-b from-[#6d8ec9] to-[#3f5c94] text-2xl font-black text-white shadow-[0_3px_0_#26375e] transition active:translate-y-[2px] active:shadow-none disabled:opacity-60 sm:h-20 sm:text-3xl"
          >
            <span aria-hidden="true" className="text-xl sm:text-2xl">
              💣
            </span>
            {value}
          </button>
        ))}
      </div>

      <div
        data-testid="defense-tip"
        className="mt-2 rounded-2xl bg-white/5 px-3 py-2 text-xs leading-snug text-white/80 sm:text-sm"
      >
        {tip}
      </div>

      {pop ? (
        <span
          key={pop.key}
          className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 animate-[celebratePop_0.9s_ease-out_forwards] text-2xl font-black text-amber-300"
        >
          {pop.text}
        </span>
      ) : null}

      {done ? (
        <div
          data-testid="defense-result"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 px-6 text-center backdrop-blur-sm"
        >
          <div className="text-5xl">{phase === 'won' ? '🏆' : '💥'}</div>
          <div className="text-xl font-black">
            {phase === 'won' ? '城门守住了！' : '城墙被撞破了'}
          </div>
          <div className="text-sm text-white/80">本局得分 {run.score}</div>
        </div>
      ) : null}
    </div>
  );
}
