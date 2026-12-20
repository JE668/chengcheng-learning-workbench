'use client';

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  angleGap,
  buildClockRun,
  CLOCK_BASE_SCORE,
  CLOCK_BONUS_PER_STREAK,
  CLOCK_CLEAN_BONUS,
  CLOCK_LEVELS,
  CLOCK_WIN_HEART_BONUS,
  normalizeClockLevel,
  type ClockRound,
  clockTag,
} from '@/lib/game-rules/clock-shop';
import { readFocusTag } from '@/lib/game-focus';

/** 首帧/无种子时的占位局（固定种子，保证 SSR 与客户端首帧一致）。 */
const PREVIEW_SEED = 20261218;

/** 挂在车间墙上的装饰钟：全部是确定值，SSR 与客户端首帧一致。 */
const WALL_CLOCKS: { left: string; rot: number; delay: string }[] = [
  { left: '4%', rot: -8, delay: '0s' },
  { left: '19%', rot: 6, delay: '0.7s' },
  { left: '34%', rot: -4, delay: '1.4s' },
  { left: '50%', rot: 9, delay: '0.3s' },
  { left: '65%', rot: -6, delay: '1.1s' },
  { left: '80%', rot: 4, delay: '1.8s' },
  { left: '93%', rot: -2, delay: '0.5s' },
];

/** 车间墙上挂着的工具（纯装饰）。 */
const TOOLS = ['🔧', '🪛', '🪚', '📏', '🧰', '⚙️'];

type Phase = 'work' | 'wrong' | 'ok' | 'won' | 'lost';
type Hand = 'hour' | 'minute';

const CX = 120;
const CY = 120;

/** 表盘刻度：整点长、分钟短。 */
const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = ((i * 6 - 90) * Math.PI) / 180;
  const long = i % 5 === 0;
  const r1 = long ? 88 : 96;
  return {
    key: i,
    long,
    x1: CX + r1 * Math.cos(a),
    y1: CY + r1 * Math.sin(a),
    x2: CX + 104 * Math.cos(a),
    y2: CY + 104 * Math.sin(a),
  };
});

/** 1..12 的数字位置。 */
const NUMERALS = Array.from({ length: 12 }, (_, i) => {
  const n = i + 1;
  const a = ((n * 30 - 90) * Math.PI) / 180;
  return { n, x: CX + 78 * Math.cos(a), y: CY + 78 * Math.sin(a) + 7 };
});

export interface ClockShopProps {
  onFinish: (score: number) => void;
  level?: number;
}

function norm(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** 指针角度反推「几点几分」，给表盘下方的电子读数用。 */
function readHands(hourDeg: number, minuteDeg: number): string {
  const minute = Math.round(minuteDeg / 6) % 60;
  const raw = norm(hourDeg) / 30;
  let hour = minute === 0 ? Math.round(raw) : Math.floor(raw);
  hour %= 12;
  if (hour === 0) hour = 12;
  return hour + ':' + (minute < 10 ? '0' + minute : String(minute));
}

/** 指针尖端的坐标（拖动热区画在这里）。 */
function tipPoint(deg: number, len: number): { x: number; y: number } {
  const a = ((norm(deg) - 90) * Math.PI) / 180;
  return { x: CX + len * Math.cos(a), y: CY + len * Math.sin(a) };
}

/** 指针角度对应的「差几分钟 / 差多少」提示，帮孩子自己改。 */
function hintFor(round: ClockRound, hourDeg: number, minuteDeg: number): string {
  const mGap = angleGap(minuteDeg, round.expectedMinuteDeg);
  if (mGap > round.tolerance) {
    return '分针差 ' + Math.round(mGap / 6) + ' 分钟，先把分针拨到点子上。';
  }
  if (round.minute === 0) return '分针对了！整点的时候，时针要正好指着数字。';
  if (round.minute === 30) return '分针对了！半时的时候，时针要停在两个数字正中间。';
  return '分针对了！时针再挪一挪，看看它应该落在哪两个数字之间。';
}

export function ClockShop({ onFinish, level }: ClockShopProps) {
  const lv = normalizeClockLevel(level ?? 1);
  const cfg = CLOCK_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'clock-shop',
    maxBattery: cfg.hearts,
    regen: 0,
    base: CLOCK_BASE_SCORE,
    bonusPerStreak: CLOCK_BONUS_PER_STREAK,
    onFinish,
  });

  const [rounds, setRounds] = useState<ClockRound[]>(() =>
    buildClockRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('work');
  const [hearts, setHearts] = useState(cfg.hearts);
  const [hourDeg, setHourDeg] = useState(0);
  const [minuteDeg, setMinuteDeg] = useState(0);
  const [tip, setTip] = useState('');
  const [pop, setPop] = useState<{ key: number; delta: number } | null>(null);
  const [dragging, setDragging] = useState<Hand | null>(null);

  const phaseRef = useRef<Phase>('work');
  const heartsRef = useRef(cfg.hearts);
  const roundIdxRef = useRef(0);
  const attemptsRef = useRef(0);
  const finishedRef = useRef(false);
  const draggingRef = useRef<Hand | null>(null);
  const timersRef = useRef<number[]>([]);
  const dialRef = useRef<SVGSVGElement | null>(null);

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

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('clock-shop') ?? timeSeed();
    setRounds(buildClockRun(seed, lv, readFocusTag()));
    setRoundIdx(0);
    roundIdxRef.current = 0;
    setHearts(cfg.hearts);
    heartsRef.current = cfg.hearts;
    setHourDeg(0);
    setMinuteDeg(0);
    setTip('');
    goPhase('work');
    run.reset();
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  });

  const total = rounds.length;
  const round = rounds[Math.min(roundIdx, total - 1)];
  const readout = readHands(hourDeg, minuteDeg);
  const locked = phase !== 'work';

  function nudgeHour(delta: number) {
    if (locked) return;
    setHourDeg((d) => norm(d + delta));
  }

  /** 分针每拨 5 分钟，时针跟着走 2.5°（真实钟表就是这样联动的）。 */
  function nudgeMinute(delta: number) {
    if (locked) return;
    setMinuteDeg((m) => norm(m + delta));
    setHourDeg((d) => norm(d + (delta > 0 ? 2.5 : -2.5)));
  }

  function angleAt(e: ReactPointerEvent<SVGSVGElement>): number | null {
    const el = dialRef.current;
    if (!el) return null;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    return norm((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  }

  function grabHand(hand: Hand, e: ReactPointerEvent<SVGCircleElement>) {
    if (locked) return;
    e.preventDefault();
    draggingRef.current = hand;
    setDragging(hand);
  }

  function dragHand(e: ReactPointerEvent<SVGSVGElement>) {
    const hand = draggingRef.current;
    if (!hand || locked) return;
    const deg = angleAt(e);
    if (deg === null) return;
    if (hand === 'minute') setMinuteDeg(norm(Math.round(deg / 6) * 6));
    else setHourDeg(norm(Math.round(deg * 2) / 2));
  }

  function releaseHand() {
    draggingRef.current = null;
    setDragging(null);
  }

  function vibrate() {
    try {
      navigator.vibrate?.([40, 40, 40]);
    } catch {
      /* 忽略：部分浏览器不支持震动 */
    }
  }

  function deliver() {
    if (locked) return;
    const hourNow = norm(Math.round(hourDeg));
    const minuteNow = norm(Math.round(minuteDeg));
    attemptsRef.current += 1;
    recordGameAction([hourNow, minuteNow]);
    const ok =
      angleGap(hourNow, round.expectedHourDeg) <= round.tolerance &&
      angleGap(minuteNow, round.expectedMinuteDeg) <= round.tolerance;

    if (ok) {
      sfxCorrect();
      const delta = run.answer(true, clockTag(round));
      if (attemptsRef.current === 1) run.bonus(CLOCK_CLEAN_BONUS);
      setPop({ key: Date.now(), delta });
      goPhase('ok');
      setTip('修好了！' + round.spoken + '，顾客很满意。');
      if (roundIdx + 1 >= total) {
        later(() => {
          goPhase('won');
          sfxStar();
          if (!finishedRef.current) {
            finishedRef.current = true;
            run.bonus(heartsRef.current * CLOCK_WIN_HEART_BONUS);
            run.finish();
          }
        }, 1600);
      } else {
        later(() => {
          roundIdxRef.current += 1;
          attemptsRef.current = 0;
          setRoundIdx(roundIdxRef.current);
          setHourDeg(0);
          setMinuteDeg(0);
          setTip('');
          goPhase('work');
        }, 1500);
      }
      return;
    }

    sfxWrong();
    vibrate();
    run.answer(false, clockTag(round));
    const next = heartsRef.current - 1;
    heartsRef.current = next;
    setHearts(next);
    setPop({ key: Date.now(), delta: 0 });
    setTip(hintFor(round, hourNow, minuteNow));
    goPhase('wrong');
    if (next <= 0) {
      later(() => {
        goPhase('lost');
        if (!finishedRef.current) {
          finishedRef.current = true;
          run.finish();
        }
      }, 1700);
    } else {
      later(() => goPhase('work'), 1900);
    }
  }

  const hourTip = tipPoint(hourDeg, 52);
  const minuteTip = tipPoint(minuteDeg, 74);

  return (
    <div
      data-testid="clock-shop"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#1b2330] text-white"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#3c4a5e_0%,#25303f_46%,#151c27_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#3a2618]/95 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/40 to-transparent"
      />
      {WALL_CLOCKS.map((c) => (
        <div
          key={c.left}
          aria-hidden
          style={{ left: c.left, transform: 'rotate(' + c.rot + 'deg)', animationDelay: c.delay }}
          className="pointer-events-none absolute top-1 h-7 w-7 rounded-full border-2 border-amber-200/25 bg-amber-100/10 animate-[mokoWobble_6s_ease-in-out_infinite]"
        />
      ))}

      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.name}
            </span>
            <div
              data-testid="hearts"
              data-count={hearts}
              className="flex items-center gap-0.5 text-sm"
            >
              {Array.from({ length: cfg.hearts }, (_, i) => (
                <span key={i} className={i < hearts ? 'opacity-100' : 'opacity-25 grayscale'}>
                  🔧
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-100/90">
            {run.streak >= 2 && <span>🔥 连对 {run.streak}</span>}
            <span data-testid="order-count">
              {roundIdx}/{total} 单
            </span>
            <span
              data-testid="clock-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100 ring-1 ring-amber-200/30"
            >
              🪙 {run.score}
              {pop && (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 whitespace-nowrap text-xs font-black text-amber-200 animate-[fadeUp_0.8s_ease-out_both]"
                >
                  {pop.delta > 0 ? '+' + pop.delta : '修好 -1'}
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="relative mb-2 flex items-start gap-2">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff6e4] text-2xl shadow-[0_3px_0_#8a5a2d]">
            {round.customerEmoji}
          </div>
          <div className="relative flex-1 rounded-2xl bg-[#fff6e4] px-3 py-2 text-[13px] font-bold leading-snug text-[#4a2f18] shadow-[0_3px_0_#8a5a2d]">
            <span className="absolute -left-1.5 top-3 h-3 w-3 rotate-45 bg-[#fff6e4]" />
            <div data-testid="customer-line">{round.orderLine}</div>
            <div className="mt-0.5 text-[11px] font-normal text-[#8a6a45]">
              报修单 ·
              <b data-testid="target-time" className="mx-1 text-[#b91c1c]">
                {round.spoken}
              </b>
              · 拨好两根指针再交活儿
            </div>
          </div>
        </div>

        <div
          className={
            'relative mx-auto flex max-w-[19rem] flex-col items-center rounded-2xl bg-black/25 p-2 ring-1 ring-white/10 ' +
            (phase === 'wrong' ? 'animate-[mokoShake_0.4s_ease-in-out] ' : '') +
            (phase === 'ok' ? 'animate-[popIn_0.3s_ease-out]' : '')
          }
        >
          <svg
            ref={dialRef}
            data-testid="dial"
            data-hour={round.hour}
            data-minute={round.minute}
            viewBox="0 0 240 240"
            role="img"
            aria-label={'表盘，指针读数是 ' + readout}
            className="h-auto w-full touch-none select-none"
            onPointerMove={dragHand}
            onPointerUp={releaseHand}
            onPointerCancel={releaseHand}
            onPointerLeave={releaseHand}
          >
            <defs>
              <radialGradient id="clockFace" cx="50%" cy="42%" r="68%">
                <stop offset="0%" stopColor="#fffdf5" />
                <stop offset="70%" stopColor="#fdf1d6" />
                <stop offset="100%" stopColor="#efdcb6" />
              </radialGradient>
            </defs>
            <circle cx={CX} cy={CY} r={114} fill="#000" opacity="0.25" />
            <circle
              cx={CX}
              cy={CY}
              r={108}
              fill="url(#clockFace)"
              stroke="#8a5a2d"
              strokeWidth={7}
            />
            {TICKS.map((t) => (
              <line
                key={t.key}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={t.long ? '#7c4a1e' : '#b99a76'}
                strokeWidth={t.long ? 3.4 : 1.6}
                strokeLinecap="round"
              />
            ))}
            {NUMERALS.map((n) => (
              <text
                key={n.n}
                x={n.x}
                y={n.y}
                textAnchor="middle"
                fontSize={19}
                fontWeight={800}
                fill="#5b3a1a"
                style={{ fontFamily: 'var(--font-kai, Kaiti SC), STKaiti, KaiTi, serif' }}
              >
                {n.n}
              </text>
            ))}
            <g transform={'rotate(' + hourDeg + ' ' + CX + ' ' + CY + ')'}>
              <line
                data-testid="hour-hand"
                data-deg={Math.round(hourDeg)}
                x1={CX}
                y1={CY}
                x2={CX}
                y2={CY - 52}
                stroke="#1f2937"
                strokeWidth={8}
                strokeLinecap="round"
              />
            </g>
            <g transform={'rotate(' + minuteDeg + ' ' + CX + ' ' + CY + ')'}>
              <line
                data-testid="minute-hand"
                data-deg={Math.round(minuteDeg)}
                x1={CX}
                y1={CY}
                x2={CX}
                y2={CY - 74}
                stroke="#b91c1c"
                strokeWidth={5}
                strokeLinecap="round"
              />
            </g>
            <circle cx={CX} cy={CY} r={8} fill="#b91c1c" stroke="#fff6e4" strokeWidth={2} />
            <circle
              data-testid="hour-handle"
              cx={hourTip.x}
              cy={hourTip.y}
              r={18}
              fill="transparent"
              className="cursor-grab"
              onPointerDown={(e) => grabHand('hour', e)}
            />
            <circle
              data-testid="minute-handle"
              cx={minuteTip.x}
              cy={minuteTip.y}
              r={18}
              fill="transparent"
              className="cursor-grab"
              onPointerDown={(e) => grabHand('minute', e)}
            />
            <circle
              cx={hourTip.x}
              cy={hourTip.y}
              r={7}
              fill="#1f2937"
              opacity={dragging === 'hour' ? 1 : 0.35}
              className="pointer-events-none"
            />
            <circle
              cx={minuteTip.x}
              cy={minuteTip.y}
              r={7}
              fill="#b91c1c"
              opacity={dragging === 'minute' ? 1 : 0.35}
              className="pointer-events-none"
            />
          </svg>
          <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-300">
            <span>表盘读数</span>
            <span
              data-testid="readout"
              className="rounded-lg bg-black/45 px-2 py-0.5 font-mono text-sm text-emerald-300 ring-1 ring-emerald-400/25"
            >
              {readout}
            </span>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
            <div className="mb-1 text-center text-[11px] font-black text-amber-200">
              时针（短针）
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <button
                type="button"
                data-testid="hour-minus"
                onClick={() => nudgeHour(-30)}
                disabled={locked}
                className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs font-black text-amber-100 ring-1 ring-white/15 transition enabled:active:scale-95 disabled:opacity-40"
              >
                − 1 时
              </button>
              <button
                type="button"
                data-testid="hour-plus"
                onClick={() => nudgeHour(30)}
                disabled={locked}
                className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs font-black text-amber-100 ring-1 ring-white/15 transition enabled:active:scale-95 disabled:opacity-40"
              >
                + 1 时
              </button>
            </div>
          </div>
          <div className="rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
            <div className="mb-1 text-center text-[11px] font-black text-rose-200">
              分针（长针）
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <button
                type="button"
                data-testid="minute-minus"
                onClick={() => nudgeMinute(-30)}
                disabled={locked}
                className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs font-black text-rose-100 ring-1 ring-white/15 transition enabled:active:scale-95 disabled:opacity-40"
              >
                − 5 分
              </button>
              <button
                type="button"
                data-testid="minute-plus"
                onClick={() => nudgeMinute(30)}
                disabled={locked}
                className="flex-1 rounded-xl bg-white/10 px-2 py-1.5 text-xs font-black text-rose-100 ring-1 ring-white/15 transition enabled:active:scale-95 disabled:opacity-40"
              >
                + 5 分
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="deliver-btn"
          onClick={deliver}
          disabled={locked}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#fbbf24] to-[#f59e0b] px-4 py-2.5 text-sm font-black text-[#4a2f18] shadow-[0_4px_0_#b45309] transition enabled:active:translate-y-0.5 enabled:active:shadow-[0_2px_0_#b45309] disabled:opacity-50"
        >
          🔧 交活儿
        </button>

        <div
          data-testid="clock-tip"
          className={
            'mt-1.5 min-h-[2.25rem] rounded-xl px-2 py-1 text-center text-[11px] font-bold leading-snug ' +
            (phase === 'wrong'
              ? 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/30'
              : phase === 'ok'
                ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/30'
                : 'bg-white/5 text-slate-300 ring-1 ring-white/10')
          }
        >
          {tip || '按住表盘上的指针拖动，或用下面的按钮一格一格拨。'}
        </div>
      </div>

      {(phase === 'won' || phase === 'lost') && (
        <div
          data-testid="clock-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-[19rem] rounded-3xl bg-[#fff6e4] p-5 text-center shadow-[0_8px_0_#8a5a2d]">
            <div className="text-4xl">{phase === 'won' ? '🕰️' : '🧰'}</div>
            <div className="mt-1 text-lg font-black text-[#4a2f18]">
              {phase === 'won' ? '今天的手表全修好了！' : '修好额度用完了'}
            </div>
            <div className="mt-1 text-xs font-bold text-[#8a6a45]">
              {phase === 'won'
                ? '街坊们都说你拨针又快又准。'
                : '关店前再练练：半时的时针要停在两个数字中间。'}
            </div>
            <div className="mt-3 flex items-center justify-center gap-3 text-xs font-black text-[#4a2f18]">
              <span className="rounded-full bg-[#f59e0b]/20 px-3 py-1">🪙 {run.score}</span>
              <span className="rounded-full bg-[#f59e0b]/20 px-3 py-1">🔧 {hearts}</span>
              <span className="rounded-full bg-[#f59e0b]/20 px-3 py-1">🔥 {run.streak}</span>
            </div>
          </div>
        </div>
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-around pb-1 text-lg opacity-30"
      >
        {TOOLS.map((t, i) => (
          <span key={t + i}>{t}</span>
        ))}
      </div>
    </div>
  );
}

export default ClockShop;
