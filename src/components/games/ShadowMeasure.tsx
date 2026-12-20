'use client';

/**
 * 影子测量（shadow-measure）
 *
 * 太阳底下立一根标杆：杆高和杆影都量好了；旁边大树只量到影子。
 * 同一时刻「影长 : 物高」处处相同，所以影长是几倍，高就是几倍。
 * 孩子把写着树高的数字卡拖到树下的木牌上；量错一次卷尺收回一格，收完就收工。
 *
 * 服务端权威：开局领种子 → 每次贴卡 recordGameAction(['place', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/shadow-measure 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { useDropDrag } from '@/lib/use-drop-drag';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  MEASURE_BASE_SCORE,
  MEASURE_PERFECT_BONUS,
  MEASURE_STREAK_BONUS,
  MEASURE_WIN_TAPE_BONUS,
  buildMeasureRun,
  measureConfig,
  meterText,
  normalizeMeasureLevel,
  type MeasureRound,
} from '@/lib/game-rules/shadow-measure';
import { focusRounds } from '@/lib/game-focus';
import { measureTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20270105;
const START_TIP = '影子长几倍，高就是几倍：拿数字卡贴到大树下面的木牌上。';
type Phase = 'measure' | 'won' | 'lost';

/** 影子长度 → 地面上的宽度百分比（首帧确定，按杆影与树影的最大值归一） */
function shadowPct(value: number, max: number): string {
  if (!(max > 0)) return '0%';
  return Math.min(96, Math.max(8, Math.round((value / max) * 88))) + '%';
}

export default function ShadowMeasure({ onFinish, level }: Props) {
  const lv = normalizeMeasureLevel(level);
  const cfg = measureConfig(lv);
  const run = useGaRun({
    gameId: 'shadow-measure',
    maxBattery: cfg.tapes,
    regen: 0,
    base: MEASURE_BASE_SCORE,
    bonusPerStreak: MEASURE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<MeasureRound[]>(() =>
    focusRounds(buildMeasureRun(PREVIEW_SEED, lv), measureTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [tapes, setTapes] = useState(cfg.tapes);
  const [phase, setPhase] = useState<Phase>('measure');
  const [selected, setSelected] = useState<number | null>(null);
  const [placedCard, setPlacedCard] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('measure');
  const roundsRef = useRef<MeasureRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const tapesRef = useRef(cfg.tapes);
  const busyRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];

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
    roundIdxRef.current = 0;
    tapesRef.current = cfg.tapes;
    busyRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setTapes(cfg.tapes);
    setSelected(null);
    setPlacedCard(null);
    setShake(null);
    setPop(null);
    setTip(START_TIP);
    goPhase('measure');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('shadow-measure') ?? timeSeed();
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

  function failOut() {
    later(() => {
      goPhase('lost');
      later(finishRun, 700);
    }, 900);
  }

  /** 把第 idx 张数字卡贴到大树的木牌上 */
  function place(idx: number) {
    if (phaseRef.current !== 'measure' || busyRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (idx < 0 || idx >= current.options.length) return;
    setSelected(null);
    const value = current.options[idx];
    if (value !== current.answer) {
      // 量错了：卷尺收回一格，卡放回台面，孩子还能再量。
      recordGameAction(['place', idx]);
      run.answer(false, measureTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      tapesRef.current = Math.max(0, tapesRef.current - 1);
      setTapes(tapesRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '不对：' +
          meterText(current.poleHeight) +
          ' 米的杆子影子 ' +
          meterText(current.poleShadow) +
          ' 米，树影 ' +
          meterText(current.treeShadow) +
          ' 米，先算影长是几倍。'
      );
      if (tapesRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['place', idx]);
    const gained = run.answer(true, measureTag(round));
    sfxCorrect();
    bump('+' + gained);
    busyRef.current = true;
    setPlacedCard(idx);
    setTip(
      '量对了：树影是杆影的 ' +
        Math.round((current.treeShadow / current.poleShadow) * 10) / 10 +
        ' 倍，树就是杆的 ' +
        Math.round((current.answer / current.poleHeight) * 10) / 10 +
        ' 倍。'
    );
    if (perfectRef.current) {
      run.bonus(MEASURE_PERFECT_BONUS);
      bump('+' + MEASURE_PERFECT_BONUS + ' 完美');
    }
    const isLast = roundIdxRef.current >= roundsRef.current.length - 1;
    later(() => {
      if (isLast) {
        goPhase('won');
        const left = tapesRef.current;
        later(() => {
          run.bonus(left * MEASURE_WIN_TAPE_BONUS);
          finishRun();
        }, 800);
        return;
      }
      roundIdxRef.current += 1;
      perfectRef.current = true;
      busyRef.current = false;
      setRoundIdx(roundIdxRef.current);
      setPlacedCard(null);
      setTip('量下一棵：先看标杆的影子，再和大树的影子比。');
    }, 900);
  }

  // 投放区是带 data-drop="tree" 的木牌；selector 指的是投放区，不是被拖的卡。
  const drag = useDropDrag({
    onDrop: (payload) => place(Number(payload)),
  });

  const maxShadow = round ? Math.max(round.poleShadow, round.treeShadow) : 1;

  return (
    <div
      data-testid="shadow-measure"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#1b2a16] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_0%,#3c5a24_0%,#243d18_45%,#1b2a16_100%)"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-200/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="tape-count"
              data-count={tapes}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.tapes }, (_, i) => (
                <span key={i} className={i < tapes ? '' : 'opacity-25 grayscale'}>
                  📏
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {tapes}/{cfg.tapes}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="round-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="measure-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-200/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>🌳</span>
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
          data-testid="measure-prompt"
          className="mb-2 rounded-2xl bg-[#fdf6e3] px-3 py-2 text-[#2d2412] shadow-[0_3px_0_#b8a878]"
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#8a7550]">
            ☀️ 第 {Math.min(roundIdx + 1, rounds.length)} 棵
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 太阳与地面 ───────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 py-2 ring-1 ring-white/10">
          <div className="relative mb-1 flex items-center justify-end pr-1">
            <span aria-hidden className="text-2xl leading-none">
              ☀️
            </span>
          </div>
          <div className="grid grid-cols-2 items-end gap-1.5">
            {/* 标杆 */}
            <div className="flex flex-col items-center">
              <span
                data-testid="pole"
                data-height={round ? round.poleHeight : 0}
                data-shadow={round ? round.poleShadow : 0}
                className="flex w-9 flex-col items-center justify-end rounded-t-md bg-gradient-to-b from-[#f3e2b8] to-[#c2a06a] pb-1 text-[10px] font-black text-[#3a2a12] ring-1 ring-black/20"
                style={{ height: 58 + (round ? round.poleHeight * 6 : 0) }}
              >
                <span className="tabular-nums">{round ? meterText(round.poleHeight) : ''}</span>
                <span>米</span>
              </span>
              <span
                aria-hidden
                className="mt-0.5 h-1.5 rounded-full bg-[#0d1a08]/70"
                style={{ width: shadowPct(round ? round.poleShadow : 0, maxShadow) }}
              />
              <span className="text-[10px] font-bold text-amber-100/75">
                影子 {round ? meterText(round.poleShadow) : ''} 米
              </span>
            </div>
            {/* 大树 + 木牌 */}
            <div className="flex flex-col items-center">
              <span aria-hidden className="text-4xl leading-none">
                🌳
              </span>
              <span
                data-testid="tree"
                data-shadow={round ? round.treeShadow : 0}
                aria-hidden
                className="mt-0.5 h-1.5 rounded-full bg-[#0d1a08]/70"
                style={{ width: shadowPct(round ? round.treeShadow : 0, maxShadow) }}
              />
              <span className="text-[10px] font-bold text-amber-100/75">
                影子 {round ? meterText(round.treeShadow) : ''} 米
              </span>
              <button
                type="button"
                data-testid="tree-slot"
                data-drop="tree"
                data-filled={placedCard !== null ? 1 : 0}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  if (selected !== null) place(selected);
                }}
                className={
                  'mt-1 min-w-[4.6rem] rounded-lg px-2 py-1 text-center text-[11px] font-black shadow-[0_2px_0_#5a4222] transition-all ' +
                  (placedCard !== null
                    ? 'bg-[#e8d9a8] text-[#2d2412] ring-2 ring-amber-300'
                    : selected !== null
                      ? 'border-2 border-dashed border-amber-200/80 bg-[#8a6a3a]/40 text-amber-100'
                      : 'bg-[#8a6a3a]/60 text-amber-100')
                }
              >
                {placedCard !== null && round
                  ? '高 ' + meterText(round.options[placedCard]) + ' 米'
                  : '高 ? 米'}
              </button>
            </div>
          </div>
        </div>

        {/* ── 数字卡 ───────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 py-2 ring-1 ring-white/10">
          <p className="mb-1.5 text-[10px] font-black tracking-[0.18em] text-amber-100/60">
            卷尺台 · 按住数字卡拖到木牌，或先点卡再点木牌
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {round
              ? round.options.map((value, i) => {
                  const bad = shake === i;
                  const picked = selected === i;
                  return (
                    <button
                      key={value}
                      type="button"
                      data-testid={'card-' + i}
                      data-card={i}
                      data-value={value}
                      aria-pressed={picked}
                      onPointerDown={(e) => {
                        drag.begin(String(i), meterText(value) + ' 米', e);
                      }}
                      onClick={() => {
                        if (drag.consumeClick()) return;
                        setSelected((cur) => (cur === i ? null : i));
                        setTip('拿起了「' + meterText(value) + ' 米」，点大树下面的木牌贴上。');
                      }}
                      className={
                        'flex touch-none flex-col items-center rounded-xl px-2.5 py-1.5 shadow-[0_3px_0_#4a3a1e] transition-all ' +
                        (picked
                          ? 'bg-gradient-to-b from-[#fff3cf] to-[#e2c68a] text-[#2d2412] ring-2 ring-amber-200'
                          : 'bg-gradient-to-b from-[#f5e6bd] to-[#cdb076] text-[#2d2412]') +
                        (bad ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
                      }
                    >
                      <span className="text-base font-black leading-none tabular-nums">
                        {meterText(value)}
                      </span>
                      <span className="text-[9px] font-bold text-[#5a4a2a]">米</span>
                    </button>
                  );
                })
              : null}
          </div>
        </div>

        <p
          data-testid="measure-tip"
          className="min-h-[2.1rem] rounded-xl bg-black/25 px-2.5 py-1 text-[11px] font-bold leading-snug text-amber-50/85 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'measure' ? (
          <p
            data-testid="measure-result"
            className="mt-2 rounded-xl bg-[#fdf6e3] px-3 py-2 text-center text-sm font-black text-[#2d2412]"
          >
            {phase === 'won'
              ? '🌳 ' +
                rounds.length +
                ' 棵树都量完了！剩 ' +
                tapes +
                ' 格卷尺，每格 ' +
                MEASURE_WIN_TAPE_BONUS +
                ' 分。'
              : '📏 卷尺收光了：先比影子是几倍，再来一次。'}
          </p>
        ) : null}
      </div>

      {drag.ghost ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex w-[4.4rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-b from-[#f5e6bd] to-[#cdb076] px-1 py-1.5 text-[11px] font-black text-[#2d2412] shadow-lg ring-2 ring-amber-200"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
        >
          {drag.ghost.text}
        </span>
      ) : null}
    </div>
  );
}
