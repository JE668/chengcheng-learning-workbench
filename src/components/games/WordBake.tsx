'use client';

/**
 * 单词烘焙房（word-bake）
 *
 * 拼读：顾客点一块写着某个单词的蛋糕，孩子听一遍，再从字母架上取字母卡
 * 按顺序排进烤盘，排满了才能送进烤箱。字母放错就烤糊一次，整块蛋糕要重排。
 *
 * 服务端权威：开局领种子 → 每取一块字母 recordGameAction(['tile', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/word-bake 判分（见 game-verify.verifyWordBake）。
 * 刻意不使用萌可元素：这是街角烘焙房，不是萌可乐园。
 */
import { useDropDrag } from '@/lib/use-drop-drag';
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { speakEn } from '@/lib/speak';
import {
  BAKE_BASE_SCORE,
  BAKE_LEVELS,
  BAKE_PERFECT_BONUS,
  BAKE_STREAK_BONUS,
  BAKE_WIN_BURN_BONUS,
  buildBakeRun,
  normalizeBakeLevel,
  type BakeRound,
} from '@/lib/game-rules/word-bake';
import { focusRounds } from '@/lib/game-focus';
import { bakeTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261218;

type Phase = 'bake' | 'won' | 'lost';

/** 装饰：柜台里摆着的点心（固定值，保证首帧确定） */
const SHOWCASE = ['🧁', '🍩', '🥐', '🍪'];
/** 点单的顾客（按下单顺序轮换，固定顺序） */
const CUSTOMERS = ['👩‍🍳', '🧒', '👵', '👨', '🐻'];

export default function WordBake({ onFinish, level }: Props) {
  const lv = normalizeBakeLevel(level);
  const cfg = BAKE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'word-bake',
    maxBattery: cfg.burns,
    regen: 0,
    base: BAKE_BASE_SCORE,
    bonusPerStreak: BAKE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<BakeRound[]>(() =>
    focusRounds(buildBakeRun(PREVIEW_SEED, lv), bakeTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [pos, setPos] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [burns, setBurns] = useState(cfg.burns);
  const [phase, setPhase] = useState<Phase>('bake');
  const [baking, setBaking] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('先点🔊听一听，再把字母按顺序放进烤盘。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);
  // 拖拽与点选共用 place()：按住字母拖到烤盘上，或者直接点字母
  const drag = useDropDrag({ onDrop: (payload) => place(Number(payload)) });

  const phaseRef = useRef<Phase>('bake');
  const roundsRef = useRef<BakeRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const posRef = useRef(0);
  const usedRef = useRef<number[]>([]);
  const burnsRef = useRef(cfg.burns);
  const bakingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const letters = round.word.word.split('');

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

  function speakWord() {
    try {
      speakEn(round.word.word, 0.7);
    } catch {
      /* 没有语音环境就只看图片，不影响答题 */
    }
  }

  function resetGame(seed: number) {
    const next = focusRounds(buildBakeRun(seed, lv), bakeTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    posRef.current = 0;
    usedRef.current = [];
    burnsRef.current = cfg.burns;
    bakingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPos(0);
    setUsed([]);
    setBurns(cfg.burns);
    setBaking(false);
    setShake(null);
    setPop(null);
    setTip('先点🔊听一听，再把字母按顺序放进烤盘。');
    goPhase('bake');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('word-bake') ?? timeSeed();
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
    if (phaseRef.current !== 'bake' || bakingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (usedRef.current.includes(idx)) return;
    const letter = current.tray[idx];
    if (letter === undefined) return;
    const want = current.word.word.split('')[posRef.current];
    recordGameAction(['tile', idx]);
    if (letter !== want) {
      run.answer(false, bakeTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      burnsRef.current = Math.max(0, burnsRef.current - 1);
      setBurns(burnsRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip('「' + letter + '」放错了，烤糊一次。这块卡放回字母架，再听一遍。');
      if (burnsRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, bakeTag(round));
    sfxCorrect();
    bump('+' + gained);
    const nextPos = posRef.current + 1;
    posRef.current = nextPos;
    usedRef.current = usedRef.current.concat([idx]);
    setPos(nextPos);
    setUsed(usedRef.current);
    if (nextPos >= want.length && nextPos >= current.word.word.length) {
      if (perfectRef.current) {
        run.bonus(BAKE_PERFECT_BONUS);
        bump('+' + BAKE_PERFECT_BONUS + ' 完美');
        setTip('一个字母都没放错！排满了，点烤箱烤出来。');
      } else {
        setTip('排满了，点烤箱把它烤出来。');
      }
      bakingRef.current = true;
      setBaking(true);
      return;
    }
    setTip('对，接着放第 ' + (nextPos + 1) + ' 块。');
  }

  function bake() {
    if (phaseRef.current !== 'bake' || !bakingRef.current) return;
    sfxStar();
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(burnsRef.current * BAKE_WIN_BURN_BONUS);
        finishRun();
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    posRef.current = 0;
    usedRef.current = [];
    perfectRef.current = true;
    bakingRef.current = false;
    setRoundIdx(roundIdxRef.current);
    setPos(0);
    setUsed([]);
    setBaking(false);
    setShake(null);
    setTip('新订单来啦，先点🔊听一听这个单词。');
  }

  const customer = CUSTOMERS[roundIdx % CUSTOMERS.length];
  const filled = used.map((i) => round.tray[i]);

  return (
    <div
      data-testid="word-bake"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#2a1508] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#8a4a17_0%,#5a2c0d_48%,#2a1508_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(255,150,60,0.22),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="burn-count"
              data-count={burns}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.burns }, (_, i) => (
                <span key={i} className={i < burns ? '' : 'opacity-25 grayscale'}>
                  🔥
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {burns}/{cfg.burns}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="word-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="bake-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-amber-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="order"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#fff4dc] px-3 py-2 text-[#4a2a12] shadow-[0_4px_0_rgba(0,0,0,0.25)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            {customer}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#a2622a]">
              order
            </p>
            <p className="text-[12.5px] font-bold leading-snug">{round.orderLine}</p>
          </div>
          <button
            type="button"
            data-testid="hear-btn"
            onClick={() => {
              sfxClick();
              speakWord();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f6c56b] text-lg shadow-[0_3px_0_#b07a34] transition hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a2622a]"
            aria-label="再听一遍这个单词"
          >
            🔊
          </button>
        </div>

        <div
          data-testid="tray"
          data-drop="tray"
          className="rounded-3xl bg-[#3a2010] p-2.5 ring-1 ring-white/10"
        >
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.18em] text-amber-200/60">
            <span>
              烤盘 {pos}/{letters.length}
            </span>
            <span className="flex items-center gap-1 tracking-normal">
              {SHOWCASE.map((c, i) => (
                <span key={i} aria-hidden className="text-sm opacity-70">
                  {c}
                </span>
              ))}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {letters.map((_, i) => {
              const ch = i < filled.length ? filled[i] : null;
              return (
                <span
                  key={i}
                  data-testid={'slot-' + i}
                  data-filled={ch ? '1' : '0'}
                  className={
                    ch
                      ? 'flex h-11 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-[#fff3d6] to-[#f2c879] text-2xl font-black text-[#5a3412] shadow-[0_3px_0_#b07a34] animate-[popIn_0.2s_ease-out_both]'
                      : 'flex h-11 w-9 items-center justify-center rounded-xl border-2 border-dashed border-amber-200/35 text-xs font-bold text-amber-200/35'
                  }
                >
                  {ch ?? i + 1}
                </span>
              );
            })}
          </div>
        </div>

        <div
          data-testid="rack"
          className="mt-2 grid grid-cols-5 gap-1.5 rounded-2xl bg-black/25 p-2 ring-1 ring-white/10 sm:grid-cols-6"
        >
          {round.tray.map((ch, i) => {
            const spent = used.includes(i);
            return (
              <button
                key={i}
                type="button"
                data-testid={'tile-' + i}
                data-letter={ch}
                disabled={spent || baking}
                onPointerDown={(e) => drag.begin(String(i), ch, e)}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  place(i);
                }}
                className={
                  'h-11 touch-none rounded-lg text-2xl font-black uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ' +
                  (spent
                    ? 'bg-white/5 text-white/20'
                    : 'bg-gradient-to-b from-[#f8d79a] to-[#d99a45] text-[#4a2a12] shadow-[0_3px_0_#8a5a2d] hover:-translate-y-0.5 active:translate-y-0.5') +
                  (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out] ring-2 ring-red-400' : '')
                }
              >
                {ch}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center gap-2">
          <p
            data-testid="bake-tip"
            className="flex-1 rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-amber-100/80 ring-1 ring-white/5"
          >
            {tip}
          </p>
          <button
            type="button"
            data-testid="bake-btn"
            disabled={!baking}
            onClick={bake}
            className={
              'h-10 shrink-0 rounded-full px-4 text-sm font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ' +
              (baking
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#3a1c08] shadow-[0_3px_0_#a2410b] hover:-translate-y-0.5 active:translate-y-0.5'
                : 'bg-white/10 text-white/35')
            }
          >
            🔥 送进烤箱
          </button>
        </div>
      </div>

      {phase === 'bake' ? null : (
        <div
          data-testid="bake-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e4] p-5 text-center text-[#4a2a12] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🎉' : '🔥'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '今天的蛋糕全出炉啦！' : '烤箱糊味太浓了'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#8a5a2d]">
              {phase === 'won'
                ? '拼了 ' + rounds.length + ' 个单词，还剩 ' + burns + ' 次机会。'
                : '烤糊 ' + cfg.burns + ' 次，先把这块「' + round.word.word + '」记住。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#a2622a]">
              {phase === 'won'
                ? '剩余机会奖励 +' + burns * BAKE_WIN_BURN_BONUS
                : '再听一遍，慢慢拼。'}
            </p>
          </div>
        </div>
      )}
      {drag.ghost ? (
        <div
          data-testid="drag-ghost"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-gradient-to-b from-[#f8d79a] to-[#d99a45] px-4 py-2 text-2xl font-black uppercase text-[#4a2a12] shadow-[0_3px_0_#8a5a2d]"
        >
          {drag.ghost.text}
        </div>
      ) : null}
    </div>
  );
}
