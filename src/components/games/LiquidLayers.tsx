'use client';

/**
 * 液体分层（liquid-layers）
 *
 * 杯子里从下往上：蜂蜜 1.4、清水 1、食用油 0.92。物体放进去一路下沉，
 * 直到遇到比自己重的液体就停在那层表面——所以要连比三个数，
 * 还要说出「停在哪两层的交界」。物体卡写着密度，拖到四个停靠位置之一。
 * 停错一次滴管漏一格，漏光就收工。
 *
 * 服务端权威：开局领种子 → 每次放卡 recordGameAction(['drop', 下标, 位置]) →
 * 结束时服务端按同一种子重放 game-rules/liquid-layers 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { useDropDrag } from '@/lib/use-drop-drag';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  LAYER_LIQUIDS,
  LAYER_SLOTS,
  LIQUID_BASE_SCORE,
  LIQUID_PERFECT_BONUS,
  LIQUID_STREAK_BONUS,
  LIQUID_WIN_DROP_BONUS,
  buildLiquidRun,
  liquidConfig,
  normalizeLiquidLevel,
  slotOf,
  type LayerSlot,
  type LiquidRound,
} from '@/lib/game-rules/liquid-layers';
import { focusRounds } from '@/lib/game-focus';
import { liquidTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20270109;
const START_TIP = '先看物体密度：比油轻就停在油面上，比蜂蜜重就落杯底。';
type Phase = 'sort' | 'won' | 'lost';

/** 三层的颜色（从下往上画：蜂蜜 → 清水 → 食用油） */
const BAND: Record<'honey' | 'water' | 'oil', string> = {
  honey: 'bg-gradient-to-b from-[#d99a2b] to-[#9a5c08]',
  water: 'bg-gradient-to-b from-[#7fd0e8] to-[#3d93b5]',
  oil: 'bg-gradient-to-b from-[#e8d79a] to-[#c0a24a]',
};

export default function LiquidLayers({ onFinish, level }: Props) {
  const lv = normalizeLiquidLevel(level);
  const cfg = liquidConfig(lv);
  const run = useGaRun({
    gameId: 'liquid-layers',
    maxBattery: cfg.drops,
    regen: 0,
    base: LIQUID_BASE_SCORE,
    bonusPerStreak: LIQUID_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<LiquidRound[]>(() =>
    focusRounds(buildLiquidRun(PREVIEW_SEED, lv), liquidTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [drops, setDrops] = useState(cfg.drops);
  const [phase, setPhase] = useState<Phase>('sort');
  const [placed, setPlaced] = useState<{ idx: number; slot: LayerSlot }[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('sort');
  const roundsRef = useRef<LiquidRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const dropsRef = useRef(cfg.drops);
  const placedRef = useRef<{ idx: number; slot: LayerSlot }[]>([]);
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
    const next = focusRounds(buildLiquidRun(seed, lv), liquidTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    dropsRef.current = cfg.drops;
    placedRef.current = [];
    busyRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setDrops(cfg.drops);
    setPlaced([]);
    setSelected(null);
    setShake(null);
    setPop(null);
    setTip(START_TIP);
    goPhase('sort');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('liquid-layers') ?? timeSeed();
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

  /** 把第 idx 个物体放进 slot 位置 */
  function place(idx: number, slot: string) {
    if (phaseRef.current !== 'sort' || busyRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (idx < 0 || idx >= current.objects.length) return;
    if (!LAYER_SLOTS.some((s) => s.id === slot)) return;
    if (placedRef.current.some((p) => p.idx === idx)) return;
    setSelected(null);
    const obj = current.objects[idx];
    const want = slotOf(obj.density);
    if (slot !== want) {
      // 停错位置：滴管漏一格，物体还留在桌上，孩子还能再试。
      recordGameAction(['drop', idx, slot]);
      run.answer(false, liquidTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      dropsRef.current = Math.max(0, dropsRef.current - 1);
      setDrops(dropsRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      const label = LAYER_SLOTS.find((s) => s.id === want)?.label ?? '';
      setTip('不对：' + obj.name + ' 密度 ' + obj.density + '，它该停在「' + label + '」。');
      if (dropsRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['drop', idx, slot]);
    const gained = run.answer(true, liquidTag(round));
    sfxCorrect();
    bump('+' + gained);
    placedRef.current = [...placedRef.current, { idx, slot: want }];
    setPlaced(placedRef.current);
    if (placedRef.current.length < current.objects.length) {
      setTip(
        obj.name +
          '（' +
          obj.density +
          '）停在了' +
          LAYER_SLOTS.find((s) => s.id === want)?.label +
          '。'
      );
      return;
    }
    // 这一杯放完：完美则加完美分，然后换下一杯。
    busyRef.current = true;
    if (perfectRef.current) {
      run.bonus(LIQUID_PERFECT_BONUS);
      bump('+' + LIQUID_PERFECT_BONUS + ' 完美');
    }
    const isLast = roundIdxRef.current >= roundsRef.current.length - 1;
    later(() => {
      if (isLast) {
        goPhase('won');
        const left = dropsRef.current;
        later(() => {
          run.bonus(left * LIQUID_WIN_DROP_BONUS);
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
      setTip('换一杯：三层液体不变，还是先比密度。');
    }, 800);
  }

  // 投放区是带 data-drop 的四个停靠位置；selector 指投放区，不是被拖的卡。
  const drag = useDropDrag({
    onDrop: (payload, el) => place(Number(payload), el.getAttribute('data-drop') ?? ''),
  });

  return (
    <div
      data-testid="liquid-layers"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#151d2b] text-sky-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_0%,#2c4258_0%,#1b2836_45%,#151d2b_100%)"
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
              data-testid="drop-count"
              data-count={drops}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.drops }, (_, i) => (
                <span key={i} className={i < drops ? '' : 'opacity-25 grayscale'}>
                  🧪
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {drops}/{cfg.drops}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="jar-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="liquid-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-200/15 px-2.5 py-1 text-sm font-black text-sky-100"
            >
              <span aria-hidden>🧫</span>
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
          data-testid="liquid-prompt"
          className="mb-2 rounded-2xl bg-[#f4fbff] px-3 py-2 text-[#14303c] shadow-[0_3px_0_#7ea9b8]"
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#5b8496]">
            🫙 第 {Math.min(roundIdx + 1, rounds.length)} 杯
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 杯子剖面 ─────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 py-2 ring-1 ring-white/10">
          <div
            data-testid="jar"
            className="mx-auto flex w-40 flex-col overflow-hidden rounded-b-xl rounded-t-md ring-1 ring-white/20"
          >
            {(['oil', 'water', 'honey'] as const).map((id) => {
              const liquid = LAYER_LIQUIDS.find((l) => l.id === id)!;
              return (
                <div
                  key={id}
                  data-layer={id}
                  className={
                    'flex h-6 items-center justify-between px-2 text-[10px] font-black text-[#102028] ' +
                    BAND[id]
                  }
                >
                  <span>
                    {liquid.emoji} {liquid.name}
                  </span>
                  <span className="tabular-nums">{liquid.density}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 四个停靠位置 ─────────────────────────────── */}
        <div className="mb-2 grid grid-cols-4 gap-1">
          {LAYER_SLOTS.map((slot) => {
            const list = placed.filter((p) => p.slot === slot.id);
            return (
              <button
                key={slot.id}
                type="button"
                data-testid={'slot-' + slot.id}
                data-drop={slot.id}
                data-count={list.length}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  if (selected !== null) place(selected, slot.id);
                }}
                className={
                  'flex min-h-[3.6rem] flex-col rounded-xl px-1 py-1 text-left ring-1 transition-all ' +
                  'bg-sky-300/10 ring-sky-200/25' +
                  (selected !== null ? ' border-2 border-dashed border-sky-100/60' : '')
                }
                aria-label={slot.label}
              >
                <span className="text-[11px] font-black leading-tight text-sky-100/90">
                  {slot.label}
                </span>
                <span className="text-[9px] font-bold leading-tight text-sky-100/55">
                  {slot.hint}
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {list.map((p) => (
                    <span
                      key={p.idx}
                      className="rounded-md bg-white/12 px-1 py-0.5 text-[10px] font-bold"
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
            实验桌 · 按住物体拖到位置上，或先点物体再点位置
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
                        setTip(
                          '拿起来了：' + obj.name + '（密度 ' + obj.density + '），点一个位置。'
                        );
                      }}
                      className={
                        'flex touch-none flex-col items-center rounded-xl px-2 py-1 shadow-[0_3px_0_#122434] transition-all ' +
                        (done
                          ? 'bg-white/8 opacity-40'
                          : picked
                            ? 'bg-gradient-to-b from-[#eaf6ff] to-[#b9d8e6] text-[#14303c] ring-2 ring-sky-200'
                            : 'bg-gradient-to-b from-[#dff0f7] to-[#a9c9d8] text-[#14303c]') +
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
          data-testid="liquid-tip"
          className="min-h-[2.1rem] rounded-xl bg-black/25 px-2.5 py-1 text-[11px] font-bold leading-snug text-sky-50/85 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'sort' ? (
          <p
            data-testid="liquid-result"
            className="mt-2 rounded-xl bg-[#f4fbff] px-3 py-2 text-center text-sm font-black text-[#14303c]"
          >
            {phase === 'won'
              ? '🧫 ' +
                rounds.length +
                ' 杯都放好了！剩 ' +
                drops +
                ' 格滴管，每格 ' +
                LIQUID_WIN_DROP_BONUS +
                ' 分。'
              : '🧪 滴管漏光了：先比密度，再来一次。'}
          </p>
        ) : null}
      </div>

      {drag.ghost ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex w-[4.4rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-b from-[#dff0f7] to-[#a9c9d8] px-1 py-1.5 text-[11px] font-black text-[#14303c] shadow-lg ring-2 ring-sky-200"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
        >
          {drag.ghost.text}
        </span>
      ) : null}
    </div>
  );
}
