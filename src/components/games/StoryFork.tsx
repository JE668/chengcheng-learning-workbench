'use client';

/**
 * 故事岔路（story-fork）
 *
 * 一条主线的短篇推理故事：铜铃丢了，孩子当小侦探，每一处场景给出几个说法，只有一个是靠得住的那步。
 * 选对了故事往前走，选错了折一次「回看」；回看用完，故事就停在那里。
 *
 * 服务端权威：开局领种子 → 每次选择 recordGameAction(['choice', 选项下标]) →
 * 结束时服务端按同一种子重放 game-rules/story-fork 判分（见 game-verify.verifyStoryFork）。
 * 刻意不使用萌可元素：这是巷子里的旧事，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  STORY_BASE_SCORE,
  STORY_LEVELS,
  STORY_PERFECT_BONUS,
  STORY_STREAK_BONUS,
  STORY_WIN_LOOK_BONUS,
  buildStoryRun,
  normalizeStoryLevel,
  type ForkRound,
} from '@/lib/game-rules/story-fork';
import { focusRounds } from '@/lib/game-focus';
import { forkTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261231;

const LAMPS = ['🕯️', '🔦', '🏮', '🕯️', '🔦'];

type Phase = 'play' | 'won' | 'lost';

const OPENING = '读一读场景，选最靠得住的那一步。';

export default function StoryFork({ onFinish, level }: Props) {
  const lv = normalizeStoryLevel(level);
  const cfg = STORY_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'story-fork',
    maxBattery: cfg.looks,
    regen: 0,
    base: STORY_BASE_SCORE,
    bonusPerStreak: STORY_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ForkRound[]>(() =>
    focusRounds(buildStoryRun(PREVIEW_SEED, lv), forkTag)
  );
  const [idx, setIdx] = useState(0);
  const [looks, setLooks] = useState(cfg.looks);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const idxRef = useRef(0);
  const looksRef = useRef(cfg.looks);
  const roundsRef = useRef<ForkRound[]>(rounds);
  const cleanRef = useRef(true);
  const busyRef = useRef(false);
  const popKeyRef = useRef(0);
  const shakeKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const lamp = LAMPS[idx % LAMPS.length];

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
    const next = focusRounds(buildStoryRun(seed, lv), forkTag);
    roundsRef.current = next;
    idxRef.current = 0;
    looksRef.current = cfg.looks;
    cleanRef.current = true;
    busyRef.current = false;
    setBusy(false);
    setRounds(next);
    setIdx(0);
    setLooks(cfg.looks);
    setPicked(null);
    setShake(null);
    setPop(null);
    setTip(OPENING);
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('story-fork') ?? timeSeed();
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

  function nextStep() {
    busyRef.current = false;
    setBusy(false);
    setPicked(null);
    const next = idxRef.current + 1;
    idxRef.current = next;
    setIdx(next);
    if (next >= roundsRef.current.length) {
      run.bonus(looksRef.current * STORY_WIN_LOOK_BONUS);
      goPhase('won');
      sfxStar();
      setTip('案子讲清楚了，铜铃也回家了。');
      later(finishRun, 700);
      return;
    }
    setTip(OPENING);
  }

  function choose(i: number) {
    if (phaseRef.current !== 'play' || busyRef.current) return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    const ok = i === r.answer;
    recordGameAction(['choice', i]);
    sfxClick();
    if (ok) {
      busyRef.current = true;
      setBusy(true);
      const gained = run.answer(true, forkTag(round));
      const perfect = cleanRef.current ? STORY_PERFECT_BONUS : 0;
      if (perfect > 0) run.bonus(perfect);
      setPicked(i);
      sfxCorrect();
      bump('+' + (gained + perfect));
      setTip('这一步站得住，故事往下走。');
      later(nextStep, 760);
      return;
    }
    run.answer(false, forkTag(round));
    cleanRef.current = false;
    sfxWrong();
    vibrate();
    const left = looksRef.current - 1;
    looksRef.current = left;
    setLooks(left);
    shakeKeyRef.current += 1;
    setShake(shakeKeyRef.current);
    later(() => setShake(null), 460);
    if (left <= 0) {
      setTip('回看次数用完了，故事停在这里。');
      goPhase('lost');
      later(finishRun, 900);
      return;
    }
    setTip('这一步走偏了……回头再看一遍场景，还剩 ' + left + ' 次回看。');
  }

  const done = phase !== 'play';
  return (
    <div
      data-testid="story-fork"
      className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-3xl bg-[#140e08] p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-white sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #3b2a1a, #241a11 55%, #140e08)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-white/5 px-3 py-2 text-sm"
      >
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🕯️</span>
          <span data-testid="look-count" data-count={looks} className="font-bold">
            {looks}
          </span>
          <span className="text-white/60">/{cfg.looks}</span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🔥</span>
          <span data-testid="streak" className="font-bold">
            {run.streak}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">📖</span>
          <span data-testid="step-count" data-count={idx} className="font-bold">
            {idx}/{rounds.length}
          </span>
        </span>
        <span data-testid="fork-score" className="font-bold text-emerald-300">
          {run.score}
        </span>
      </div>

      <div className="mb-2 flex items-start gap-2 rounded-2xl bg-[#fdf6e3] px-3 py-3 text-[#2a1c10]">
        <span aria-hidden="true" className="text-2xl leading-none">
          {lamp}
        </span>
        <p data-testid="scene" className="text-sm leading-relaxed sm:text-base">
          {round.scene}
        </p>
      </div>

      <div
        data-testid="order"
        className={
          'mb-2 rounded-2xl bg-white/5 px-3 py-2 text-sm font-semibold leading-snug sm:text-base ' +
          (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
        }
      >
        {round.orderLine}
      </div>

      <div data-testid="fork-choices" className="flex flex-col gap-2">
        {round.choices.map((c, i) => (
          <button
            key={i}
            type="button"
            data-testid={'choice-' + i}
            data-ok={c.ok ? '1' : '0'}
            disabled={done || busy}
            onClick={() => choose(i)}
            className={
              'flex min-h-12 items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm font-semibold leading-snug transition active:translate-y-[2px] disabled:opacity-60 sm:text-base ' +
              (picked === i
                ? 'bg-gradient-to-b from-emerald-300 to-emerald-500 text-[#0d2a1c] shadow-[0_4px_0_#14603f]'
                : 'bg-gradient-to-b from-[#f7e8c8] to-[#e0c99a] text-[#3a2a14] shadow-[0_4px_0_#8a6f3c]')
            }
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/10 text-xs font-bold">
              {i + 1}
            </span>
            <span>{c.text}</span>
          </button>
        ))}
      </div>

      <div
        data-testid="fork-tip"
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
          data-testid="fork-result"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 px-6 text-center backdrop-blur-sm"
        >
          <div className="text-5xl">{phase === 'won' ? '🔔' : '🕯️'}</div>
          <div className="text-xl font-black">
            {phase === 'won' ? '案子讲清楚了' : '回看次数用完了'}
          </div>
          <div className="text-sm text-white/80">本局得分 {run.score}</div>
        </div>
      ) : null}
    </div>
  );
}
