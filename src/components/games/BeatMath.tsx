'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { useMountEffect } from '@/lib/use-mount-effect';
import {
  BEAT_BASE_SCORE,
  BEAT_PERFECT_BONUS,
  BEAT_STREAK_BONUS,
  BEAT_WIN_MISS_BONUS,
  beatConfig,
  buildBeatRun,
  normalizeBeatLevel,
} from '@/lib/game-rules/beat-math';
import { focusRounds } from '@/lib/game-focus';
import { beatTag } from '@/lib/game-rules/more-tags';

/** 首帧占位种子：SSR 与首帧渲染必须一致，真实种子在挂载后再换。 */
const PREVIEW_SEED = 20261231;
const OPENING = '跟着节拍走，一拍一道口算，敲出答案的个位。';
const KEYS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const DRUMMERS = ['🥁', '🎧', '🧒', '👩‍🎤', '🐻'];

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

function vibrate() {
  try {
    navigator.vibrate?.(18);
  } catch {
    // 某些浏览器不支持振动，忽略。
  }
}

export default function BeatMath({ onFinish, level }: Props) {
  const lv = normalizeBeatLevel(level);
  const cfg = beatConfig(lv);
  const [seed, setSeed] = useState(PREVIEW_SEED);
  const rounds = useMemo(() => focusRounds(buildBeatRun(seed, lv), beatTag), [seed, lv]);

  const [idx, setIdx] = useState(0);
  const [misses, setMisses] = useState(cfg.misses);
  const [phase, setPhase] = useState<'play' | 'won' | 'lost'>('play');
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [hit, setHit] = useState(false);

  const finishedRef = useRef(false);
  const idxRef = useRef(0);
  const missesRef = useRef(cfg.misses);
  const phaseRef = useRef<'play' | 'won' | 'lost'>('play');
  const roundsRef = useRef(rounds);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const popKeyRef = useRef(0);
  const shakeKeyRef = useRef(0);

  useEffect(() => {
    idxRef.current = idx;
  }, [idx]);
  useEffect(() => {
    missesRef.current = misses;
  }, [misses]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    roundsRef.current = rounds;
  }, [rounds]);

  const later = useCallback((fn: () => void, ms: number) => {
    const timer = setTimeout(fn, ms);
    timersRef.current.push(timer);
  }, []);

  const run = useGaRun({
    gameId: 'beat-math',
    maxBattery: cfg.misses,
    regen: 0,
    base: BEAT_BASE_SCORE,
    bonusPerStreak: BEAT_STREAK_BONUS,
    onFinish,
  });

  const finishRun = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.finish();
  }, [run]);

  const bump = useCallback(
    (text: string) => {
      popKeyRef.current += 1;
      setPop(text);
      const key = popKeyRef.current;
      later(() => {
        if (popKeyRef.current === key) setPop(null);
      }, 900);
    },
    [later]
  );

  const advance = useCallback(() => {
    const next = idxRef.current + 1;
    idxRef.current = next;
    setIdx(next);
    setHit(false);
    if (next >= roundsRef.current.length) {
      setPhase('won');
      phaseRef.current = 'won';
      sfxStar();
      later(() => {
        run.bonus(missesRef.current * BEAT_WIN_MISS_BONUS);
        setTip(
          '整场拍子走完了！还剩 ' +
            missesRef.current +
            ' 次机会，结算 +' +
            missesRef.current * BEAT_WIN_MISS_BONUS
        );
      }, 300);
      later(finishRun, 900);
      return;
    }
    setTip('第 ' + (next + 1) + ' 拍来了，敲出答案的个位。');
  }, [finishRun, later, run]);

  const loseMiss = useCallback(
    (reason: string) => {
      // 用 ref 取当前这一拍：round 是本文件后面才声明的渲染期常量，闭包里引用会被规则判为「先用后声明」
      const cur = roundsRef.current[idxRef.current];
      run.answer(false, cur ? beatTag(cur) : undefined);
      sfxWrong();
      vibrate();
      shakeKeyRef.current += 1;
      setShake(shakeKeyRef.current);
      const left = missesRef.current - 1;
      missesRef.current = left;
      setMisses(left);
      if (left <= 0) {
        setTip(reason + '机会用完了，下场再练。');
        setPhase('lost');
        phaseRef.current = 'lost';
        later(finishRun, 900);
        return;
      }
      setTip(reason + '还剩 ' + left + ' 次机会。');
      later(advance, 500);
    },
    [advance, finishRun, later, run]
  );

  const tap = useCallback(
    (digit: number) => {
      if (phaseRef.current !== 'play' || finishedRef.current) return;
      const round = roundsRef.current[idxRef.current];
      if (!round) return;
      sfxClick();
      recordGameAction(['tap', digit]);
      if (digit === round.digit) {
        const gained = run.answer(true, beatTag(round));
        run.bonus(BEAT_PERFECT_BONUS);
        sfxCorrect();
        setHit(true);
        bump('+' + (gained + BEAT_PERFECT_BONUS));
        setTip('正好一拍！' + round.text.replace(' = ?', '') + ' 的个位就是 ' + round.digit + '。');
        later(advance, 420);
        return;
      }
      loseMiss('这一拍敲偏了，');
    },
    [advance, bump, later, loseMiss, run]
  );

  // 每拍计时：走完还没敲就算踩空（客户端决定事件，服务端只重放）。
  useEffect(() => {
    if (phase !== 'play') return;
    const timer = setTimeout(() => {
      if (finishedRef.current || phaseRef.current !== 'play') return;
      recordGameAction(['skip']);
      loseMiss('这一拍踩空了，');
    }, cfg.msPerBeat);
    return () => clearTimeout(timer);
  }, [cfg.msPerBeat, phase, idx, loseMiss]);

  const resetGame = useCallback(
    (nextSeed: number) => {
      setSeed(nextSeed);
      setIdx(0);
      idxRef.current = 0;
      setMisses(cfg.misses);
      missesRef.current = cfg.misses;
      setPhase('play');
      phaseRef.current = 'play';
      setTip(OPENING);
      setPop(null);
      setHit(false);
    },
    [cfg.misses]
  );

  useMountEffect(() => {
    finishedRef.current = false;
    const seedNow = getGameSeed('beat-math') ?? timeSeed();
    resetGame(seedNow);
    run.reset();
    return () => {
      timersRef.current.forEach((timer) => clearTimeout(timer));
      timersRef.current = [];
    };
  });

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const done = phase !== 'play';
  const drummer = DRUMMERS[Math.min(idx, DRUMMERS.length - 1)];

  return (
    <div
      data-testid="beat-math"
      className="mx-auto w-full max-w-lg select-none rounded-3xl p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #2b1a4d, #170f2b 55%, #0b0716)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="flex items-center justify-between gap-2 rounded-2xl bg-white/10 px-3 py-2 text-white"
      >
        <div className="flex items-center gap-1.5 text-xs font-black">
          <span className="text-base">🔋</span>
          <span>机会</span>
          <span data-testid="miss-count" data-count={misses} className="text-amber-300">
            {misses}
          </span>
        </div>
        <div className="text-xs font-black">
          连击{' '}
          <span data-testid="streak" className="text-fuchsia-300">
            {run.streak}
          </span>
        </div>
        <div className="text-xs font-black">
          拍{' '}
          <span data-testid="beat-count" data-count={idx} className="text-cyan-300">
            {idx}
          </span>
          <span className="text-white/50">/{rounds.length}</span>
        </div>
        <div data-testid="beat-score" className="text-sm font-black text-amber-200">
          {run.score}
        </div>
      </div>

      <div className="mt-2 rounded-2xl bg-[#fff6e0] p-3 text-[#2a1a10] shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-black text-[#7a5a20]">
            {DRUMMERS[0]} 夜场鼓手 <span className="text-base">{drummer}</span>
          </div>
          <div className="rounded-full bg-[#2a1a10] px-2 py-0.5 text-[10px] font-black text-amber-200">
            {cfg.name} · {cfg.title}
          </div>
        </div>
        <div data-testid="beat" className="mt-2 text-center">
          <div className="text-[11px] font-bold text-[#7a5a20]">{round.orderLine}</div>
          <div className="mt-1 text-3xl font-black tracking-wide">{round.text}</div>
          <div className="mt-1 text-[11px] font-bold text-[#7a5a20]">敲答案的个位</div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e2cf9c]">
          <div
            key={idx}
            className="h-full rounded-full bg-[#2a1a10]"
            style={{
              animation: 'beatSweep ' + cfg.msPerBeat + 'ms linear forwards',
              transformOrigin: 'left center',
            }}
          />
        </div>
      </div>

      <div data-testid="beat-bar" className="mt-2 flex flex-wrap items-center justify-center gap-1">
        {rounds.map((item, i) => (
          <span
            key={item.id}
            data-testid={'beat-' + i}
            data-done={i < idx ? '1' : '0'}
            className={
              'h-2.5 w-2.5 rounded-full ' +
              (i < idx ? 'bg-fuchsia-400' : i === idx ? 'bg-amber-300' : 'bg-white/20')
            }
          />
        ))}
      </div>

      <div data-testid="beat-pad" className="mt-2 grid grid-cols-5 gap-1.5">
        {KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            data-testid={'key-' + digit}
            data-digit={digit}
            disabled={done}
            onClick={() => tap(digit)}
            className={
              'h-14 rounded-2xl text-2xl font-black shadow-[0_3px_0_#5b3f8f] transition active:translate-y-0.5 active:shadow-none ' +
              (done
                ? 'bg-white/20 text-white/40'
                : 'bg-gradient-to-b from-[#8d6bd8] to-[#5b3f8f] text-white')
            }
          >
            {digit}
          </button>
        ))}
      </div>

      <div
        data-testid="beat-tip"
        className={
          'relative mt-2 rounded-2xl bg-white/10 px-3 py-2 text-center text-xs font-bold text-white/90 ' +
          (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
        }
        key={shake}
      >
        {tip}
        {pop && (
          <span
            key={pop}
            className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 text-base font-black text-amber-300 animate-[celebratePop_0.9s_ease-out_forwards]"
          >
            {pop}
          </span>
        )}
        {hit && <span className="ml-1 text-emerald-300">✓</span>}
      </div>

      {done && (
        <div
          data-testid="beat-result"
          className="mt-2 rounded-2xl bg-white/15 px-3 py-2 text-center text-sm font-black text-white"
        >
          {phase === 'won'
            ? '🎉 整场拍子走完了，剩 ' + misses + ' 次机会'
            : '😵 机会用完，下场再练'}
        </div>
      )}
    </div>
  );
}
