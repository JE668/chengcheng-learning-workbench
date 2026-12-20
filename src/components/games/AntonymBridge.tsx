'use client';

/**
 * 反义词搭桥（antonym-bridge）
 *
 * 河上断了一座桥：左岸立着一块木牌写着词，孩子把反义词木料拖到
 * 中间的空桥板上，桥才接通。拖错一次桥板裂一道缝（耗一块木料）。
 *
 * 平板上的操作：按住木牌就能拖（Pointer Events，触屏与鼠标同一套），
 * 也可以先点一下木牌选中、再点桥板放上去（不方便拖的时候用）。
 *
 * 服务端权威：开局领种子 → 每次放牌 recordGameAction(['drop', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/antonym-bridge 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  BRIDGE_BASE_SCORE,
  BRIDGE_LEVELS,
  BRIDGE_PERFECT_BONUS,
  BRIDGE_STREAK_BONUS,
  BRIDGE_WIN_PLANK_BONUS,
  buildBridgeRun,
  normalizeBridgeLevel,
  type BridgeRound,
} from '@/lib/game-rules/antonym-bridge';
import { focusRounds } from '@/lib/game-focus';
import { bridgeTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261226;

type Phase = 'build' | 'won' | 'lost';

const START_TIP = '按住木牌拖到中间的空桥板上；不方便拖就先点木牌，再点桥板。';

/** 河岸上的固定景物（保证首帧确定） */
const SCENERY = ['🌉', '🦆', '🌿', '⛰️'];

interface DragState {
  idx: number;
  x: number;
  y: number;
}

export default function AntonymBridge({ onFinish, level }: Props) {
  const lv = normalizeBridgeLevel(level);
  const cfg = BRIDGE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'antonym-bridge',
    maxBattery: cfg.planks,
    regen: 0,
    base: BRIDGE_BASE_SCORE,
    bonusPerStreak: BRIDGE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<BridgeRound[]>(() =>
    focusRounds(buildBridgeRun(PREVIEW_SEED, lv), bridgeTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [planks, setPlanks] = useState(cfg.planks);
  const [phase, setPhase] = useState<Phase>('build');
  const [placing, setPlacing] = useState(false);
  const [filled, setFilled] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('build');
  const roundsRef = useRef<BridgeRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const planksRef = useRef(cfg.planks);
  const placingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const plankRef = useRef<HTMLDivElement | null>(null);
  const movedRef = useRef(false);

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
    const next = focusRounds(buildBridgeRun(seed, lv), bridgeTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    planksRef.current = cfg.planks;
    placingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPlanks(cfg.planks);
    setPlacing(false);
    setFilled(null);
    setSelected(null);
    setDrag(null);
    setShake(null);
    setPop(null);
    setNote(null);
    setTip(START_TIP);
    goPhase('build');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('antonym-bridge') ?? timeSeed();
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

  /** 把一张木牌放到桥板上 */
  function place(idx: number) {
    if (phaseRef.current !== 'build' || placingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (idx < 0 || idx >= current.options.length) return;
    setSelected(null);
    if (current.options[idx] !== current.pair.right) {
      // 拖错了：桥板裂一道缝，这块木料已经用掉，木牌还在台上。
      recordGameAction(['drop', idx]);
      run.answer(false, bridgeTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      planksRef.current = Math.max(0, planksRef.current - 1);
      setPlanks(planksRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '「' +
          current.options[idx] +
          '」不是「' +
          current.pair.left +
          '」的反义词，桥板裂了一道缝，木料白费。'
      );
      if (planksRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['drop', idx]);
    const gained = run.answer(true, bridgeTag(round));
    sfxCorrect();
    bump('+' + gained);
    placingRef.current = true;
    setPlacing(true);
    setFilled(current.options[idx]);
    setTip('「' + current.pair.left + '」和「' + current.options[idx] + '」正好相反，桥接通了！');
    sfxStar();
    if (perfectRef.current) {
      run.bonus(BRIDGE_PERFECT_BONUS);
      bump('+' + BRIDGE_PERFECT_BONUS + ' 一次搭好');
    }
    setNote(
      '「' +
        current.pair.left +
        '」' +
        current.pair.emoji +
        ' ↔ 「' +
        current.options[idx] +
        '」：一对反义词。'
    );
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(planksRef.current * BRIDGE_WIN_PLANK_BONUS);
        finishRun();
      }, 900);
      return;
    }
    roundIdxRef.current += 1;
    later(() => {
      setRoundIdx(roundIdxRef.current);
      placingRef.current = false;
      perfectRef.current = true;
      setPlacing(false);
      setFilled(null);
      setSelected(null);
      setNote(null);
      setTip('下一座桥断了，左岸换了个词。');
    }, 900);
  }

  /** 落点是不是桥板：优先用 elementFromPoint，取不到就按矩形判断 */
  function overPlank(x: number, y: number): boolean {
    try {
      const el =
        typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
      const hit =
        el && (el as HTMLElement).closest
          ? (el as HTMLElement).closest('[data-drop="plank"]')
          : null;
      if (hit) return true;
    } catch {
      /* 部分环境没有 elementFromPoint，退回矩形判断 */
    }
    const plank = plankRef.current;
    if (!plank) return false;
    const r = plank.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function startDrag(idx: number, e: React.PointerEvent) {
    if (phaseRef.current !== 'build' || placingRef.current) return;
    movedRef.current = false;
    setSelected(null);
    setDrag({ idx, x: e.clientX, y: e.clientY });
    const move = (ev: PointerEvent) => {
      movedRef.current = true;
      setDrag({ idx, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (overPlank(ev.clientX, ev.clientY)) {
        place(idx);
        return;
      }
      if (!movedRef.current) setSelected((cur) => (cur === idx ? null : idx));
      setTip('木牌没放到桥板上，再试一次（也可以先点木牌再点桥板）。');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  return (
    <div
      data-testid="antonym-bridge"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0e1c2a] text-sky-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#2b6a8a_0%,#123246_55%,#0e1c2a_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(80,190,255,0.14),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-sky-300/15 px-2 py-0.5 text-[10px] font-black text-sky-100 ring-1 ring-sky-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="plank-count"
              data-count={planks}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.planks }, (_, i) => (
                <span key={i} className={i < planks ? '' : 'opacity-25 grayscale'}>
                  🪵
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {planks}/{cfg.planks}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="bridge-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="bridge-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-300/15 px-2.5 py-1 text-sm font-black text-sky-100"
            >
              <span aria-hidden>🌉</span>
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
          data-testid="bridge-prompt"
          className="mb-2 rounded-2xl bg-[#fdf3e0] px-3 py-2 text-[#3a2a14] shadow-[0_3px_0_#a8895a]"
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#8a6a3a]">
            {SCENERY[roundIdx % SCENERY.length]} 第 {Math.min(roundIdx + 1, rounds.length)} 座桥
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 河与桥 ───────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/30 px-2 py-3 ring-1 ring-white/10">
          <div className="flex items-center justify-center gap-1.5">
            <span
              data-testid="left-word"
              data-word={round ? round.pair.left : ''}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#c8a06a] to-[#9a7340] text-[#3a2a14] shadow-[0_3px_0_#6a4a22]"
            >
              <span className="text-2xl leading-none">{round ? round.pair.emoji : '🌿'}</span>
              <span className="mt-0.5 text-base font-black leading-none">
                {round ? round.pair.left : ''}
              </span>
            </span>
            <span aria-hidden className="text-lg text-white/40">
              ···
            </span>
            <div
              ref={plankRef}
              data-testid="plank"
              data-drop="plank"
              data-filled={filled ? 1 : 0}
              role="button"
              tabIndex={0}
              aria-label="桥板：把选中的木牌放上来"
              aria-disabled={selected === null}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && selected !== null) {
                  e.preventDefault();
                  place(selected);
                }
              }}
              onClick={() => {
                if (selected !== null) place(selected);
              }}
              className={
                'flex h-16 min-w-[5.5rem] flex-1 flex-col items-center justify-center rounded-xl px-2 text-center transition-all ' +
                (filled
                  ? 'bg-gradient-to-b from-[#f0cf8a] to-[#c99a4a] text-[#3a2408] shadow-[0_3px_0_#7a5a22]'
                  : selected !== null
                    ? 'border-2 border-dashed border-amber-200/80 bg-amber-100/10 text-amber-100'
                    : 'border-2 border-dashed border-white/25 bg-white/5 text-sky-100/60')
              }
            >
              <span className="text-base font-black leading-none">{filled ?? '放这里'}</span>
              <span className="mt-0.5 text-[9px] font-bold opacity-70">
                {filled ? '桥接通了' : '空桥板'}
              </span>
            </div>
            <span aria-hidden className="text-lg text-white/40">
              ···
            </span>
            <span className="flex h-16 w-16 flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#c8a06a] to-[#9a7340] text-[#3a2a14] shadow-[0_3px_0_#6a4a22]">
              <span className="text-2xl leading-none">🏝️</span>
              <span className="mt-0.5 text-[10px] font-black leading-none">对岸</span>
            </span>
          </div>
        </div>

        {/* ── 木料台 ───────────────────────────────────── */}
        <div
          data-testid="tray"
          className="mb-2 rounded-2xl bg-black/30 px-2 py-2 ring-1 ring-white/10"
        >
          <p className="mb-1.5 text-[10px] font-black tracking-[0.18em] text-sky-100/60">
            木料台 · 按住拖到桥板（或用过一次就没了）
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {round
              ? round.options.map((word, i) => {
                  const used = filled !== null && word === filled;
                  const bad = shake === i;
                  const picked = selected === i;
                  return (
                    <button
                      key={word + i}
                      type="button"
                      data-testid={'tile-' + i}
                      data-word={word}
                      data-used={used ? 1 : 0}
                      data-selected={picked ? 1 : 0}
                      disabled={phase !== 'build' || placing || used}
                      onPointerDown={(e) => startDrag(i, e)}
                      className={
                        'tap flex h-12 w-14 touch-none items-center justify-center rounded-lg text-base font-black transition-all ' +
                        (bad
                          ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                          : used
                            ? 'bg-white/5 text-white/25'
                            : picked
                              ? 'bg-gradient-to-b from-[#ffe9a8] to-[#f0c060] text-[#3a2408] ring-2 ring-amber-200'
                              : 'bg-gradient-to-b from-[#fdf0cf] to-[#e8c98a] text-[#3a2408] shadow-[0_3px_0_#8a6a3a] active:translate-y-0.5')
                      }
                    >
                      {word}
                    </button>
                  );
                })
              : null}
          </div>
        </div>

        {note ? (
          <p
            data-testid="bridge-note"
            className="mb-2 rounded-2xl bg-sky-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-sky-100 ring-1 ring-sky-200/30"
          >
            🪵 {note}
          </p>
        ) : null}

        <p
          data-testid="bridge-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-sky-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'build' && (
          <div
            data-testid="bridge-result"
            className="mt-2 rounded-2xl bg-[#fdf3e0] px-4 py-3 text-center text-[#3a2a14] shadow-[0_4px_0_#a8895a]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 五座桥都接通了！' : '🪵 木料用完了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#8a6a3a]">
              {phase === 'won'
                ? '两岸都能走人了，小木匠今天可以收工。'
                : '拖错了几次，木料耗光了，攒够木料再来搭。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>

      {drag && round ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex h-12 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-b from-[#fff6d8] to-[#e8c98a] text-base font-black text-[#3a2408] shadow-lg ring-2 ring-amber-200"
          style={{ left: drag.x, top: drag.y }}
        >
          {round.options[drag.idx]}
        </span>
      ) : null}
    </div>
  );
}
