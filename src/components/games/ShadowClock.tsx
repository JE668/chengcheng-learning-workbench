'use client';

/**
 * 影子时钟（shadow-clock）
 *
 * 院子里的杆子：孩子看提示卡上的时刻和太阳方向，把「该有的影子」
 * 从木牌上拖到杆子底下。拖错了吹灭一根蜡烛，蜡烛灭完就收工。
 *
 * 平板操作：按住影子卡就能拖（Pointer Events，触屏与鼠标同一套），
 * 也可以先点一下卡片选中、再点地上的影子槽（不方便拖的时候用）。
 *
 * 服务端权威：开局领种子 → 每次放卡 recordGameAction(['place', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/shadow-clock 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  SHADOW_BASE_SCORE,
  SHADOW_LEVELS,
  SHADOW_PERFECT_BONUS,
  SHADOW_STREAK_BONUS,
  SHADOW_WIN_CANDLE_BONUS,
  buildShadowRun,
  clockText,
  normalizeShadowLevel,
  shadowOf,
  type ShadowDir,
  type ShadowRound,
  type ShadowShape,
} from '@/lib/game-rules/shadow-clock';
import { focusRounds } from '@/lib/game-focus';
import { shadowTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261227;

type Phase = 'watch' | 'won' | 'lost';

const START_TIP = '按住一张影子卡拖到杆子底下；不方便拖就先点卡片，再点地上的影子槽。';

const DIR_TEXT: Record<ShadowDir, string> = { left: '朝左', center: '在杆子底下', right: '朝右' };

/** 天上固定的景物（保证首帧确定） */
const SKY = ['☁️', '🐦', '🏡'];

/** 画一个「杆子 + 影子」的小图：卡片和地上都用同一套形状 */
function ShadowArt({ shape, ghost }: { shape: ShadowShape | null; ghost?: boolean }) {
  const dir = shape?.dir;
  const len = shape?.len ?? 1;
  const width = 14 + len * 12;
  const style: React.CSSProperties =
    dir === 'center'
      ? { width: width * 0.45, left: '50%', transform: 'translateX(-50%)' }
      : dir === 'left'
        ? { width, right: '50%', transform: 'skewX(-36deg)' }
        : { width, left: '50%', transform: 'skewX(36deg)' };
  return (
    <span className="relative flex h-9 w-full items-end justify-center">
      <span
        className={
          'absolute bottom-1 left-1/2 h-6 w-[3px] -translate-x-1/2 rounded-full ' +
          (ghost ? 'bg-[#5a4326]' : 'bg-[#3a2a14]')
        }
      />
      {dir ? (
        <span
          className={
            'absolute bottom-1 h-[4px] origin-bottom rounded-full ' +
            (ghost ? 'bg-[#5a4326]/55' : 'bg-[#2a1a0c]/70')
          }
          style={style}
        />
      ) : null}
      <span className="absolute bottom-0 h-[2px] w-full rounded-full bg-[#2a1a0c]/25" />
    </span>
  );
}

export default function ShadowClock({ onFinish, level }: Props) {
  const lv = normalizeShadowLevel(level);
  const cfg = SHADOW_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'shadow-clock',
    maxBattery: cfg.candles,
    regen: 0,
    base: SHADOW_BASE_SCORE,
    bonusPerStreak: SHADOW_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ShadowRound[]>(() =>
    focusRounds(buildShadowRun(PREVIEW_SEED, lv), shadowTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [candles, setCandles] = useState(cfg.candles);
  const [phase, setPhase] = useState<Phase>('watch');
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<ShadowShape | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('watch');
  const roundsRef = useRef<ShadowRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const candlesRef = useRef(cfg.candles);
  const placingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const slotRef = useRef<HTMLDivElement | null>(null);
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
    const next = focusRounds(buildShadowRun(seed, lv), shadowTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    candlesRef.current = cfg.candles;
    placingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setCandles(cfg.candles);
    setPlacing(false);
    setPlaced(null);
    setSelected(null);
    setDrag(null);
    setShake(null);
    setPop(null);
    setNote(null);
    setTip(START_TIP);
    goPhase('watch');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('shadow-clock') ?? timeSeed();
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

  /** 把一张影子卡放到杆子底下 */
  function place(idx: number) {
    if (phaseRef.current !== 'watch' || placingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (idx < 0 || idx >= current.cards.length) return;
    setSelected(null);
    const answer = shadowOf(current.hour);
    const card = current.cards[idx];
    if (card.dir !== answer.dir || card.len !== answer.len) {
      // 放错了：灭一根蜡烛，卡片放回木牌，孩子还能再试。
      recordGameAction(['place', idx]);
      run.answer(false, shadowTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      candlesRef.current = Math.max(0, candlesRef.current - 1);
      setCandles(candlesRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '影子' +
          DIR_TEXT[card.dir] +
          '、长短也不对：' +
          clockText(current.hour) +
          '太阳在' +
          (current.sunSide === 'east' ? '东边' : current.sunSide === 'west' ? '西边' : '头顶') +
          '，再想想。'
      );
      if (candlesRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['place', idx]);
    const gained = run.answer(true, shadowTag(round));
    sfxCorrect();
    bump('+' + gained);
    placingRef.current = true;
    setPlacing(true);
    setPlaced(card);
    setTip('对！' + clockText(current.hour) + '的影子' + DIR_TEXT[card.dir] + '，长度也对上了。');
    sfxStar();
    if (perfectRef.current) {
      run.bonus(SHADOW_PERFECT_BONUS);
      bump('+' + SHADOW_PERFECT_BONUS + ' 一眼看准');
    }
    setNote('太阳越高影子越短：正午最短，早晚最长；上午影子朝左，下午朝右。');
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(candlesRef.current * SHADOW_WIN_CANDLE_BONUS);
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
      setPlaced(null);
      setSelected(null);
      setNote(null);
      setTip('太阳挪了挪，换一个时刻看看。');
    }, 900);
  }

  /** 落点是不是影子槽：优先用 elementFromPoint，取不到就按矩形判断 */
  function overSlot(x: number, y: number): boolean {
    try {
      const el =
        typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
      const hit =
        el && (el as HTMLElement).closest
          ? (el as HTMLElement).closest('[data-drop="shadow"]')
          : null;
      if (hit) return true;
    } catch {
      /* 部分环境没有 elementFromPoint，退回矩形判断 */
    }
    const slot = slotRef.current;
    if (!slot) return false;
    const r = slot.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function startDrag(idx: number, e: React.PointerEvent) {
    if (phaseRef.current !== 'watch' || placingRef.current) return;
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
      if (overSlot(ev.clientX, ev.clientY)) {
        place(idx);
        return;
      }
      if (!movedRef.current) setSelected((cur) => (cur === idx ? null : idx));
      setTip('影子没放到杆子底下，再试一次（也可以先点卡片再点影子槽）。');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  return (
    <div
      data-testid="shadow-clock"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#1a1430] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_0%,#5b4a9a_0%,#2f2560_45%,#1a1430_100%)]"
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
              data-testid="candle-count"
              data-count={candles}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.candles }, (_, i) => (
                <span key={i} className={i < candles ? '' : 'opacity-25 grayscale'}>
                  🕯️
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {candles}/{cfg.candles}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="clock-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="shadow-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-200/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>🌗</span>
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
          data-testid="shadow-prompt"
          className="mb-2 rounded-2xl bg-[#fdf3e0] px-3 py-2 text-[#3a2a14] shadow-[0_3px_0_#a8895a]"
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#8a6a3a]">
            🌤️ 第 {Math.min(roundIdx + 1, rounds.length)} 个时刻
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 院子：太阳 + 杆子 + 影子槽 ───────────────── */}
        <div className="mb-2 rounded-2xl bg-black/30 px-2 py-2 ring-1 ring-white/10">
          <div className="flex items-center justify-between px-1 text-lg">
            <span
              aria-hidden
              className={round && round.sunSide === 'east' ? 'opacity-100' : 'opacity-25'}
            >
              ☀️
            </span>
            <span aria-hidden className="text-xs text-white/40">
              {SKY[0]} {SKY[1]} {SKY[2]}
            </span>
            <span
              aria-hidden
              className={round && round.sunSide === 'west' ? 'opacity-100' : 'opacity-25'}
            >
              ☀️
            </span>
          </div>
          <div
            ref={slotRef}
            data-testid="shadow-slot"
            data-drop="shadow"
            data-filled={placed ? 1 : 0}
            data-dir={placed ? placed.dir : ''}
            data-len={placed ? placed.len : 0}
            role="button"
            tabIndex={0}
            aria-label="杆子底下的影子槽：把选中的影子放上来"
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
              'mx-3 mt-1 flex h-20 flex-col items-center justify-center rounded-xl px-3 transition-all ' +
              (placed
                ? 'bg-amber-100/15 ring-1 ring-amber-200/50'
                : selected !== null
                  ? 'border-2 border-dashed border-amber-200/80 bg-amber-100/10'
                  : 'border-2 border-dashed border-white/25 bg-white/5')
            }
          >
            <ShadowArt shape={placed} ghost={!placed} />
            <span className="mt-1 text-[9px] font-bold text-amber-100/70">
              {placed ? DIR_TEXT[placed.dir] + ' · 长度 ' + placed.len : '影子放这里'}
            </span>
          </div>
        </div>

        {/* ── 木牌：影子卡 ─────────────────────────────── */}
        <div
          data-testid="cards"
          className="mb-2 rounded-2xl bg-black/30 px-2 py-2 ring-1 ring-white/10"
        >
          <p className="mb-1.5 text-[10px] font-black tracking-[0.18em] text-amber-100/60">
            影子木牌 · 按住拖到杆子底下
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {round
              ? round.cards.map((card, i) => {
                  const used =
                    placed !== null && card.dir === placed.dir && card.len === placed.len;
                  const bad = shake === i;
                  const picked = selected === i;
                  return (
                    <button
                      key={card.dir + card.len}
                      type="button"
                      data-testid={'card-' + i}
                      data-dir={card.dir}
                      data-len={card.len}
                      data-used={used ? 1 : 0}
                      data-selected={picked ? 1 : 0}
                      disabled={phase !== 'watch' || placing || used}
                      onPointerDown={(e) => startDrag(i, e)}
                      className={
                        'flex w-[4.4rem] touch-none flex-col items-center rounded-lg px-1 pb-1 pt-1.5 transition-all ' +
                        (bad
                          ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                          : used
                            ? 'bg-white/5 text-white/25'
                            : picked
                              ? 'bg-gradient-to-b from-[#ffe9a8] to-[#f0c060] text-[#3a2408] ring-2 ring-amber-200'
                              : 'bg-gradient-to-b from-[#fdf0cf] to-[#e8c98a] text-[#3a2408] shadow-[0_3px_0_#8a6a3a] active:translate-y-0.5')
                      }
                    >
                      <ShadowArt shape={card} />
                    </button>
                  );
                })
              : null}
          </div>
        </div>

        {note ? (
          <p
            data-testid="shadow-note"
            className="mb-2 rounded-2xl bg-amber-200/15 px-3 py-1.5 text-[11px] font-black leading-snug text-amber-100 ring-1 ring-amber-200/30"
          >
            🌗 {note}
          </p>
        ) : null}

        <p
          data-testid="shadow-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-amber-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'watch' && (
          <div
            data-testid="shadow-result"
            className="mt-2 rounded-2xl bg-[#fdf3e0] px-4 py-3 text-center text-[#3a2a14] shadow-[0_4px_0_#a8895a]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 一天的影子都对上了！' : '🕯️ 蜡烛灭完了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#8a6a3a]">
              {phase === 'won'
                ? '太阳从东走到西，影子也跟着转了一圈。'
                : '天黑了看不见影子，明天再来吧。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>

      {drag && round ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex w-[4.4rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg bg-gradient-to-b from-[#fff6d8] to-[#e8c98a] px-1 pb-1 pt-1.5 shadow-lg ring-2 ring-amber-200"
          style={{ left: drag.x, top: drag.y }}
        >
          <ShadowArt shape={round.cards[drag.idx]} />
        </span>
      ) : null}
    </div>
  );
}
