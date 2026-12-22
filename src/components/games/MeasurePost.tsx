'use client';

/**
 * 量词快递站（measure-post）
 *
 * 街角快递驿站的量词邮戳：每件包裹贴着一个名词（带图），
 * 孩子从邮戳架上挑一枚对的量词邮戳盖上去——「一〔只〕小狗」「一〔条〕小鱼」。
 * 盖错一枚就掉一次邮戳机会，同一件包裹可以接着盖；盖对就换下一件。
 *
 * 服务端权威：开局领种子 → 每盖一枚 recordGameAction(['stamp', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/measure-post 判分（见 verifyMeasurePost）。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { useDropDrag } from '@/lib/use-drop-drag';
import { focusRounds } from '@/lib/game-focus';
import {
  MEASURE_BASE_SCORE,
  MEASURE_LEVELS,
  MEASURE_PERFECT_BONUS,
  MEASURE_STREAK_BONUS,
  MEASURE_WIN_BURN_BONUS,
  buildMeasureRun,
  measureTag,
  normalizeMeasureLevel,
  type MeasureRound,
} from '@/lib/game-rules/measure-post';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

/** 首帧占位种子：SSR 与客户端首帧必须一致，挂载后再换成真种子 */
const PREVIEW_SEED = 20261222;

type Phase = 'post' | 'won' | 'lost';

const TIP_START = '点一枚量词邮戳盖到包裹上，也可以把它拖到包裹上。';

export default function MeasurePost({ onFinish, level }: Props) {
  const lv = normalizeMeasureLevel(level);
  const cfg = MEASURE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'measure-post',
    maxBattery: cfg.burns,
    regen: 0,
    base: MEASURE_BASE_SCORE,
    bonusPerStreak: MEASURE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<MeasureRound[]>(() =>
    focusRounds(buildMeasureRun(PREVIEW_SEED, lv), measureTag)
  );
  const [idx, setIdx] = useState(0);
  const [burns, setBurns] = useState(cfg.burns);
  const [phase, setPhase] = useState<Phase>('post');
  const [picked, setPicked] = useState<{ ok: boolean; tile: number } | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(TIP_START);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('post');
  const roundsRef = useRef<MeasureRound[]>(rounds);
  const idxRef = useRef(0);
  const burnsRef = useRef(cfg.burns);
  const pickedRef = useRef<{ ok: boolean; tile: number } | null>(null);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const stamped = picked !== null && picked.ok ? round.tiles[picked.tile] : null;
  const missed = picked !== null && !picked.ok ? round.tiles[picked.tile] : null;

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
    const next = focusRounds(buildMeasureRun(seed, lv), measureTag);
    roundsRef.current = next;
    setRounds(next);
    idxRef.current = 0;
    burnsRef.current = cfg.burns;
    pickedRef.current = null;
    perfectRef.current = true;
    setIdx(0);
    setBurns(cfg.burns);
    setPicked(null);
    setShake(null);
    setPop(null);
    setTip(TIP_START);
    goPhase('post');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('measure-post') ?? timeSeed();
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

  function stamp(i: number) {
    if (phaseRef.current !== 'post' || pickedRef.current) return;
    const current = roundsRef.current[idxRef.current];
    if (!current) return;
    if (i < 0 || i >= current.tiles.length) return;
    const mw = current.tiles[i];
    const ok = mw === current.item.mw;
    recordGameAction(['stamp', i]);
    if (ok) {
      const gained = run.answer(true, measureTag(current));
      sfxCorrect();
      pickedRef.current = { ok: true, tile: i };
      setPicked({ ok: true, tile: i });
      bump('+' + gained);
      const phrase = '一' + mw + current.item.noun;
      if (perfectRef.current) {
        run.bonus(MEASURE_PERFECT_BONUS);
        bump('+' + gained + ' +' + MEASURE_PERFECT_BONUS);
        setTip('「' + phrase + '」一次就盖对！+' + MEASURE_PERFECT_BONUS + '。');
      } else {
        setTip('盖对了！「' + phrase + '」，就是这样用的。');
      }
      const last = idxRef.current + 1 >= roundsRef.current.length;
      later(() => {
        if (last) {
          goPhase('won');
          sfxStar();
          later(() => {
            run.bonus(burnsRef.current * MEASURE_WIN_BURN_BONUS);
            finishRun();
          }, 700);
        } else {
          pickedRef.current = null;
          setPicked(null);
          perfectRef.current = true;
          idxRef.current += 1;
          setIdx(idxRef.current);
          setShake(null);
          setTip('下一件包裹到了，看看它的名字，再挑一枚邮戳。');
        }
      }, 760);
      return;
    }
    run.answer(false, measureTag(current));
    sfxWrong();
    vibrate();
    perfectRef.current = false;
    burnsRef.current = Math.max(0, burnsRef.current - 1);
    setBurns(burnsRef.current);
    pickedRef.current = { ok: false, tile: i };
    setPicked({ ok: false, tile: i });
    setShake(i);
    later(() => setShake(null), 460);
    setTip(
      '「' + mw + '」盖错了——「' + current.item.noun + '」不说「一' + mw + '」。换一枚邮戳再试试。'
    );
    if (burnsRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 1000);
      return;
    }
    later(() => {
      pickedRef.current = null;
      setPicked(null);
      setTip('这件包裹还在等你，再挑一枚邮戳慢慢想。');
    }, 1100);
  }

  const drag = useDropDrag({
    onDrop: (payload) => {
      const i = Number(payload);
      if (!Number.isInteger(i)) return;
      stamp(i);
      // 拖放落地后浏览器不一定再派发 click；这里立刻复位，免得下一次点选被这次拖拽吞掉
      // （若随后真有 click 落到按钮上，stamp 里 pickedRef / phaseRef 的闸门会挡住二次计分）
      drag.consumeClick();
    },
  });

  const cols = round.tiles.length >= 5 ? 'grid-cols-5' : 'grid-cols-4';

  return (
    <div
      data-testid="measure-post"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0b1533] text-sky-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#1e3a7a_0%,#132654_52%,#0b1533_100%)]"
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
              data-testid="stamp-count"
              data-count={burns}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.burns }, (_, i) => (
                <span key={i} className={i < burns ? '' : 'opacity-25 grayscale'}>
                  📮
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {burns}/{cfg.burns}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="parcel-count" data-count={idx} className="tabular-nums">
              {Math.min(idx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="post-score"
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
          data-testid="parcel"
          data-drop="parcel"
          data-noun={round.item.noun}
          className="relative mb-2 overflow-hidden rounded-2xl bg-[#fdf7e8] text-[#2f2412] shadow-[0_4px_0_rgba(0,0,0,0.28)]"
        >
          <div
            aria-hidden
            className="h-1.5 w-full bg-[repeating-linear-gradient(90deg,#d97706_0_12px,#fdf7e8_12px_20px,#2563eb_20px_32px,#fdf7e8_32px_40px)]"
          />
          <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
            <span
              aria-hidden
              data-testid="parcel-emoji"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#f1e3c2] text-5xl leading-none shadow-inner"
            >
              {round.item.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <p data-testid="order" className="text-[11px] font-bold leading-snug text-[#7a6a3a]">
                {round.orderLine}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-2xl font-black tracking-wide">
                <span aria-hidden className="text-[#b0894a]">
                  一
                </span>
                <span
                  data-testid="parcel-slot"
                  data-stamped={stamped ? 'true' : 'false'}
                  className={
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-dashed text-2xl leading-none transition ' +
                    (stamped
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700 animate-[popIn_0.2s_ease-out_both]'
                      : missed
                        ? 'border-red-500 bg-red-50 text-red-600 animate-[mokoShake_0.4s_ease-in-out]'
                        : 'border-[#c9b17a] bg-white/60 text-[#c9b17a]')
                  }
                >
                  {stamped ?? missed ?? '？'}
                </span>
                <span data-testid="parcel-noun">{round.item.noun}</span>
              </p>
            </div>
          </div>
        </div>

        <p className="mb-1.5 flex items-center justify-between px-1 text-[10px] font-bold text-sky-100/60">
          <span>量词邮戳架 · 挑一枚盖上去</span>
          <span aria-hidden>点一下 / 拖到包裹上</span>
        </p>
        <div
          data-testid="stamp-tray"
          className={'grid gap-2 rounded-2xl bg-black/25 p-2 ring-1 ring-white/10 ' + cols}
        >
          {round.tiles.map((mw, i) => {
            const wrong = picked !== null && !picked.ok && picked.tile === i;
            const right = picked !== null && picked.ok && picked.tile === i;
            const dead = picked !== null || phase !== 'post';
            return (
              <button
                key={mw}
                type="button"
                data-testid={'stamp-' + i}
                data-mw={mw}
                aria-label={'量词邮戳 ' + mw}
                disabled={dead}
                onPointerDown={(e) => {
                  if (dead) return;
                  drag.begin(String(i), mw, e);
                }}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  stamp(i);
                }}
                className={
                  'flex aspect-square items-center justify-center rounded-full border-[3px] border-dashed text-2xl font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 ' +
                  (right
                    ? 'scale-105 border-emerald-200 bg-emerald-500 text-white shadow-[0_4px_0_#065f46]'
                    : wrong
                      ? 'border-red-200 bg-red-600/85 text-white shadow-[0_3px_0_#7f1d1d]'
                      : 'border-sky-200/70 bg-[#fdf7e8] text-[#1e3a7a] shadow-[0_4px_0_#8fa3c8] hover:-translate-y-0.5 active:translate-y-0.5') +
                  (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out] ring-2 ring-red-400' : '') +
                  (dead && !right && !wrong ? ' opacity-70' : '')
                }
              >
                {mw}
              </button>
            );
          })}
        </div>

        <p
          data-testid="post-tip"
          className="mt-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-sky-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'post' ? null : (
        <div
          data-testid="post-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fdf7e8] p-5 text-center text-[#2f2412] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🎉' : '📮'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '包裹全都寄出啦！' : '邮戳用光啦'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#6b5a2a]">
              {phase === 'won'
                ? '寄出了 ' + rounds.length + ' 件包裹，还剩 ' + burns + ' 枚邮戳。'
                : '盖错了 ' + cfg.burns + ' 次。记住：一' + round.item.mw + round.item.noun + '。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#7a6a3a]">
              {phase === 'won'
                ? '剩余邮戳奖励 +' + burns * MEASURE_WIN_BURN_BONUS
                : '先想它的样子，再挑量词：一条鱼、一只鸟、一朵花、一棵树。'}
            </p>
          </div>
        </div>
      )}

      {drag.ghost ? (
        <div
          data-testid="drag-ghost"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
          className="pointer-events-none fixed z-50 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-dashed border-sky-200 bg-[#fdf7e8] text-2xl font-black text-[#1e3a7a] shadow-[0_4px_0_#8fa3c8]"
        >
          {drag.ghost.text}
        </div>
      ) : null}
    </div>
  );
}
