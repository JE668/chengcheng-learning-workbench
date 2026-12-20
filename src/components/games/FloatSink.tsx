'use client';

/**
 * 浮沉实验（float-sink）
 *
 * 每轮一盆液体（清水 1.0 / 食用油 0.92 / 盐水 1.1 / 蜂蜜 1.4），几个物体写着密度，
 * 孩子把物体卡拖进「浮起来」或「沉下去」的筐：密度比液体小就浮。
 * 放错一次水漏一格，漏光就收工；一轮全对有完美奖励，收工按剩水加分。
 *
 * 服务端权威：开局领种子 → 每次放卡 recordGameAction(['drop', 下标, 'float'|'sink']) →
 * 结束时服务端按同一种子重放 game-rules/float-sink 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { useDropDrag } from '@/lib/use-drop-drag';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  FLOAT_BASE_SCORE,
  FLOAT_LEVELS,
  FLOAT_PERFECT_BONUS,
  FLOAT_STREAK_BONUS,
  FLOAT_WIN_SPILL_BONUS,
  buildFloatRun,
  normalizeFloatLevel,
  sideOf,
  type Bin,
  type FloatRound,
} from '@/lib/game-rules/float-sink';
import { focusRounds } from '@/lib/game-focus';
import { floatTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261231;
const START_TIP = '按住物体卡拖进筐里；不方便拖就先点物体，再点筐。';
type Phase = 'sort' | 'won' | 'lost';

/** 液体盆的颜色：按密度给一个深浅（首帧确定） */
function liquidTint(density: number): string {
  if (density > 1.3) return 'from-[#c98a1a] to-[#8a5a08]';
  if (density > 1.05) return 'from-[#9fc7e8] to-[#5f8fbd]';
  if (density < 0.95) return 'from-[#e8d79a] to-[#c0a24a]';
  return 'from-[#7fd0e8] to-[#3d93b5]';
}

export default function FloatSink({ onFinish, level }: Props) {
  const lv = normalizeFloatLevel(level);
  const cfg = FLOAT_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'float-sink',
    maxBattery: cfg.spill,
    regen: 0,
    base: FLOAT_BASE_SCORE,
    bonusPerStreak: FLOAT_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<FloatRound[]>(() =>
    focusRounds(buildFloatRun(PREVIEW_SEED, lv), floatTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [spill, setSpill] = useState(cfg.spill);
  const [phase, setPhase] = useState<Phase>('sort');
  const [placed, setPlaced] = useState<{ idx: number; bin: Bin }[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('sort');
  const roundsRef = useRef<FloatRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const spillRef = useRef(cfg.spill);
  const placedRef = useRef<{ idx: number; bin: Bin }[]>([]);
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
    const next = focusRounds(buildFloatRun(seed, lv), floatTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    spillRef.current = cfg.spill;
    placedRef.current = [];
    busyRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setSpill(cfg.spill);
    setPlaced([]);
    setSelected(null);
    setShake(null);
    setPop(null);
    setTip(START_TIP);
    goPhase('sort');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('float-sink') ?? timeSeed();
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

  /** 把第 idx 个物体放进 bin 筐 */
  function place(idx: number, bin: string) {
    if (phaseRef.current !== 'sort' || busyRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (idx < 0 || idx >= current.objects.length) return;
    if (bin !== 'float' && bin !== 'sink') return;
    if (placedRef.current.some((p) => p.idx === idx)) return;
    setSelected(null);
    const obj = current.objects[idx];
    const want = sideOf(obj, current.liquid);
    if (bin !== want) {
      // 放错筐：水漏一格，卡还留在桌上，孩子还能再试。
      recordGameAction(['drop', idx, bin]);
      run.answer(false, floatTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      spillRef.current = Math.max(0, spillRef.current - 1);
      setSpill(spillRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '不对：' +
          obj.name +
          ' 密度 ' +
          obj.density +
          '，' +
          current.liquid.name +
          ' 密度 ' +
          current.liquid.density +
          '，再比比谁大。'
      );
      if (spillRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['drop', idx, bin]);
    const gained = run.answer(true, floatTag(round));
    sfxCorrect();
    bump('+' + gained);
    placedRef.current = [...placedRef.current, { idx, bin: want }];
    setPlaced(placedRef.current);
    if (placedRef.current.length < current.objects.length) {
      setTip(obj.name + '（' + obj.density + '）比' + current.liquid.name + '轻，浮起来。');
      return;
    }
    // 这一轮放完：完美则加完美分，然后进下一盆。
    busyRef.current = true;
    if (perfectRef.current) {
      run.bonus(FLOAT_PERFECT_BONUS);
      bump('+' + FLOAT_PERFECT_BONUS + ' 完美');
    }
    const isLast = roundIdxRef.current >= roundsRef.current.length - 1;
    later(() => {
      if (isLast) {
        goPhase('won');
        const left = spillRef.current;
        later(() => {
          run.bonus(left * FLOAT_WIN_SPILL_BONUS);
          finishRun();
        }, 800);
        return;
      }
      roundIdxRef.current += 1;
      perfectRef.current = true;
      placedRef.current = [];
      busyRef.current = false;
      setRoundIdx(roundIdxRef.current);
      setPlaced([]);
      setTip('换一盆：先看液体密度，再比每个物体。');
    }, 800);
  }

  const drag = useDropDrag({
    onDrop: (payload, el) => {
      place(Number(payload), el.getAttribute('data-drop') ?? '');
    },
  });

  const floaters = placed.filter((p) => p.bin === 'float');
  const sinkers = placed.filter((p) => p.bin === 'sink');

  return (
    <div
      data-testid="float-sink"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0b2230] text-sky-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_0%,#1d5670_0%,#10374a_45%,#0b2230_100%)"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-sky-200/15 px-2 py-0.5 text-[10px] font-black text-sky-100 ring-1 ring-sky-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="spill-count"
              data-count={spill}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.spill }, (_, i) => (
                <span key={i} className={i < spill ? '' : 'opacity-25 grayscale'}>
                  💧
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {spill}/{cfg.spill}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="round-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="float-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-200/15 px-2.5 py-1 text-sm font-black text-sky-100"
            >
              <span aria-hidden>⚖️</span>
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
          data-testid="float-prompt"
          className="mb-2 rounded-2xl bg-[#f2fbff] px-3 py-2 text-[#123040] shadow-[0_3px_0_#8fb6c4]"
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#5b8496]">
            🪣 第 {Math.min(roundIdx + 1, rounds.length)} 盆
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 水盆 ─────────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 py-2 ring-1 ring-white/10">
          <div className="flex items-center gap-2">
            <div
              data-testid="liquid"
              data-density={round ? round.liquid.density : 0}
              className="flex h-20 flex-1 items-end justify-center overflow-hidden rounded-xl bg-[#0e2b3a] ring-1 ring-white/10"
            >
              <div
                className={
                  'h-3/4 w-full rounded-t-[40%] bg-gradient-to-b ' +
                  (round ? liquidTint(round.liquid.density) : 'from-[#7fd0e8] to-[#3d93b5]')
                }
              />
            </div>
            <div className="w-24 shrink-0 text-[11px] font-bold leading-tight text-sky-100/85">
              <p className="text-lg leading-none" aria-hidden>
                {round ? round.liquid.emoji : '💧'}
              </p>
              <p className="mt-1 font-black">{round ? round.liquid.name : ''}</p>
              <p className="tabular-nums text-sky-200">密度 {round ? round.liquid.density : ''}</p>
            </div>
          </div>
        </div>

        {/* ── 两个筐 ───────────────────────────────────── */}
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          {(['float', 'sink'] as Bin[]).map((bin) => {
            const list = bin === 'float' ? floaters : sinkers;
            return (
              <button
                key={bin}
                type="button"
                data-testid={'bin-' + bin}
                data-drop={bin}
                data-count={list.length}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  if (selected !== null) place(selected, bin);
                }}
                className={
                  'flex min-h-[5.5rem] flex-col rounded-xl px-1.5 py-1.5 text-left ring-1 transition-all ' +
                  (bin === 'float'
                    ? 'bg-sky-300/12 ring-sky-200/30'
                    : 'bg-indigo-300/12 ring-indigo-200/30') +
                  (selected !== null ? ' border-2 border-dashed border-sky-100/60' : '')
                }
                aria-label={bin === 'float' ? '浮起来的筐' : '沉下去的筐'}
              >
                <span className="text-[11px] font-black text-sky-100/90">
                  {bin === 'float' ? '🫧 浮起来' : '⬇️ 沉下去'}
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {list.map((p) => (
                    <span
                      key={p.idx}
                      className="rounded-md bg-white/12 px-1 py-0.5 text-[11px] font-bold"
                    >
                      {round ? round.objects[p.idx].emoji + ' ' + round.objects[p.idx].name : ''}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── 桌上的物体卡 ─────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 py-2 ring-1 ring-white/10">
          <p className="mb-1.5 text-[10px] font-black tracking-[0.18em] text-sky-100/60">
            实验桌 · 按住拖进筐，或先点物体再点筐
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {round
              ? round.objects.map((obj, i) => {
                  const done = placed.some((p) => p.idx === i);
                  const bad = shake === i;
                  const picked = selected === i;
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      data-testid={'obj-' + i}
                      data-density={obj.density}
                      data-placed={done ? 1 : 0}
                      disabled={done}
                      aria-pressed={picked}
                      onPointerDown={(e) => {
                        if (done) return;
                        drag.begin(String(i), obj.name, e);
                      }}
                      onClick={() => {
                        if (drag.consumeClick()) return;
                        if (done) return;
                        setSelected((cur) => (cur === i ? null : i));
                        setTip('拿起来了：' + obj.name + '，点一个筐放进去。');
                      }}
                      className={
                        'flex touch-none flex-col items-center rounded-xl px-2 py-1.5 shadow-[0_3px_0_#123444] transition-all ' +
                        (done
                          ? 'bg-white/8 opacity-40'
                          : picked
                            ? 'bg-gradient-to-b from-[#eaf6ff] to-[#b9d8e6] text-[#123040] ring-2 ring-sky-200'
                            : 'bg-gradient-to-b from-[#dff0f7] to-[#a9c9d8] text-[#123040]') +
                        (bad ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
                      }
                    >
                      <span className="text-xl leading-none" aria-hidden>
                        {obj.emoji}
                      </span>
                      <span className="mt-0.5 text-[11px] font-black leading-tight">
                        {obj.name}
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-[#3a5a68]">
                        {obj.density}
                      </span>
                    </button>
                  );
                })
              : null}
          </div>
        </div>

        <p
          data-testid="float-tip"
          className="min-h-[2.1rem] rounded-xl bg-black/25 px-2.5 py-1 text-[11px] font-bold leading-snug text-sky-50/85 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'sort' ? (
          <p
            data-testid="float-result"
            className="mt-2 rounded-xl bg-[#f2fbff] px-3 py-2 text-center text-sm font-black text-[#123040]"
          >
            {phase === 'won'
              ? '⚖️ ' +
                rounds.length +
                ' 盆都比完了！剩 ' +
                spill +
                ' 格水，每格 ' +
                FLOAT_WIN_SPILL_BONUS +
                ' 分。'
              : '💦 水漏光了：先比密度大小，再来一次。'}
          </p>
        ) : null}
      </div>

      {drag.ghost ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex w-[4.4rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-b from-[#dff0f7] to-[#a9c9d8] px-1 py-1.5 text-[11px] font-black text-[#123040] shadow-lg ring-2 ring-sky-200"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
        >
          {drag.ghost.text}
        </span>
      ) : null}
    </div>
  );
}
