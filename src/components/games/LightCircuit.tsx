'use client';

/**
 * 电路开关（light-circuit）
 *
 * 一盏路灯由电池和几组开关串起来：串联组要全部合上，并联组合一个就够。
 * 孩子每拨一个开关耗 1 格电，只有让灯更接近亮的那一下算对；
 * 拨错了开关弹回去，电量已经花掉。电量用完本局结束。
 *
 * 服务端权威：开局领种子 → 每拨一下 recordGameAction(['flip', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/light-circuit 判分
 * （见 game-verify.verifyLightCircuit）。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  CIRCUIT_BASE_SCORE,
  CIRCUIT_LEVELS,
  CIRCUIT_NOTES,
  CIRCUIT_PERFECT_BONUS,
  CIRCUIT_STREAK_BONUS,
  CIRCUIT_WIN_POWER_BONUS,
  buildCircuitRun,
  distanceToLit,
  flipSwitch,
  groupSatisfied,
  isLit,
  normalizeCircuitLevel,
  type CircuitRound,
} from '@/lib/game-rules/light-circuit';
import { focusRounds } from '@/lib/game-focus';
import { circuitTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261224;

type Phase = 'fix' | 'won' | 'lost';

const START_TIP = '灯不亮，是开关没合上。每拨一下都要让灯更接近亮。';

/** 街边的固定景物（保证首帧确定） */
const STREET = ['🏙️', '🌙', '🚏', '🏠'];

function groupLabel(kind: 'series' | 'parallel'): string {
  return kind === 'series' ? '串联 · 都要合上' : '并联 · 合一个就够';
}

export default function LightCircuit({ onFinish, level }: Props) {
  const lv = normalizeCircuitLevel(level);
  const cfg = CIRCUIT_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'light-circuit',
    maxBattery: cfg.power,
    regen: 0,
    base: CIRCUIT_BASE_SCORE,
    bonusPerStreak: CIRCUIT_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<CircuitRound[]>(() =>
    focusRounds(buildCircuitRun(PREVIEW_SEED, lv), circuitTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [states, setStates] = useState<boolean[]>(() =>
    focusRounds(buildCircuitRun(PREVIEW_SEED, lv), circuitTag)[0].puzzle.initial.slice()
  );
  const [power, setPower] = useState(cfg.power);
  const [phase, setPhase] = useState<Phase>('fix');
  const [fixing, setFixing] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('fix');
  const roundsRef = useRef<CircuitRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const statesRef = useRef<boolean[]>(states);
  const powerRef = useRef(cfg.power);
  const fixingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const groups = round ? round.puzzle.groups : [];
  const lit = isLit(states, groups);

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
    const next = focusRounds(buildCircuitRun(seed, lv), circuitTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    statesRef.current = next[0].puzzle.initial.slice();
    powerRef.current = cfg.power;
    fixingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setStates(statesRef.current);
    setPower(cfg.power);
    setFixing(false);
    setShake(null);
    setPop(null);
    setNote(null);
    setTip(START_TIP);
    goPhase('fix');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('light-circuit') ?? timeSeed();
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

  /** 灯亮之后把「为什么亮」讲清楚：串联全合上、并联合一个 */
  function notesOf(current: CircuitRound): string {
    const kinds: ('series' | 'parallel')[] = [];
    for (const g of current.puzzle.groups) {
      if (!kinds.includes(g.kind)) kinds.push(g.kind);
    }
    return kinds.map((k) => CIRCUIT_NOTES[k]).join(' ');
  }

  function flip(idx: number) {
    if (phaseRef.current !== 'fix' || fixingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    const before = statesRef.current;
    if (idx < 0 || idx >= before.length) return;
    recordGameAction(['flip', idx]);
    powerRef.current = Math.max(0, powerRef.current - 1);
    setPower(powerRef.current);
    const after = flipSwitch(before, idx);
    const need = distanceToLit(before, current.puzzle.groups);
    if (distanceToLit(after, current.puzzle.groups) >= need) {
      // 拨错了：灯没有更接近亮，开关弹回去；这一格电已经花掉。
      run.answer(false, circuitTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        idx === 0 || before[idx] === false
          ? '这样拨灯还是不亮，开关弹回去了，白费一格电。'
          : '合上这个开关，灯还是不亮，开关弹回去了，白费一格电。'
      );
      if (powerRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, circuitTag(round));
    sfxCorrect();
    bump('+' + gained);
    statesRef.current = after;
    setStates(after);
    if (!isLit(after, current.puzzle.groups)) {
      setTip('电流又近了一点，还差 ' + distanceToLit(after, current.puzzle.groups) + ' 下。');
      if (powerRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    // 这一盏亮了
    sfxStar();
    fixingRef.current = true;
    setFixing(true);
    setNote(notesOf(current));
    if (perfectRef.current) {
      run.bonus(CIRCUIT_PERFECT_BONUS);
      bump('+' + CIRCUIT_PERFECT_BONUS + ' 一次点亮');
      setTip('一次点亮，一点电都没浪费！');
    } else {
      setTip('灯亮了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(powerRef.current * CIRCUIT_WIN_POWER_BONUS);
        finishRun();
      }, 800);
      return;
    }
    if (powerRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    statesRef.current = roundsRef.current[roundIdxRef.current].puzzle.initial.slice();
    later(() => {
      setRoundIdx(roundIdxRef.current);
      setStates(statesRef.current);
      fixingRef.current = false;
      perfectRef.current = true;
      setFixing(false);
      setShake(null);
      setNote(null);
      setTip('下一盏灯灭了，先看它是串联还是并联。');
    }, 800);
  }

  return (
    <div
      data-testid="light-circuit"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0b1224] text-indigo-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#2b3a7a_0%,#141c3c_52%,#0b1224_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(120,160,255,0.14),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-300/15 px-2 py-0.5 text-[10px] font-black text-indigo-100 ring-1 ring-indigo-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="power-count"
              data-count={power}
              className="flex items-center gap-0.5 text-[11px] font-black text-indigo-100/90"
            >
              {Array.from({ length: cfg.power }, (_, i) => (
                <span key={i} className={i < power ? '' : 'opacity-25 grayscale'}>
                  ⚡
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {power}/{cfg.power}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-indigo-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="lamp-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="light-score"
              className="relative flex items-center gap-1 rounded-full bg-indigo-300/15 px-2.5 py-1 text-sm font-black text-indigo-100"
            >
              <span aria-hidden>💡</span>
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

        {/* ── 提示卡 ───────────────────────────────────── */}
        <div
          data-testid="light-prompt"
          className={
            'mb-2 rounded-2xl bg-[#eef2ff] px-3 py-2 text-[#232a4a] shadow-[0_3px_0_#7a86b8]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#5a6690]">
            {STREET[roundIdx % STREET.length]} 第 {Math.min(roundIdx + 1, rounds.length)} 盏路灯
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 电路板 ───────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/35 px-2 py-2 ring-1 ring-white/10">
          <div className="mb-2 flex items-center justify-center gap-2">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-2xl"
              aria-hidden
            >
              🔋
            </span>
            <span
              aria-hidden
              className={
                'h-1.5 flex-1 rounded-full ' +
                (lit ? 'bg-gradient-to-r from-amber-300 to-yellow-200' : 'bg-white/15')
              }
            />
            <div
              data-testid="bulb"
              data-lit={lit ? 1 : 0}
              className={
                'flex h-14 w-14 items-center justify-center rounded-full text-3xl transition-all ' +
                (lit
                  ? 'bg-[radial-gradient(circle,#fde68a_0%,#f59e0b_60%,#b45309_100%)] shadow-[0_0_22px_6px_rgba(253,224,71,0.55)]'
                  : 'bg-white/10 grayscale')
              }
            >
              <span aria-hidden>{lit ? '💡' : '🌑'}</span>
            </div>
            <span
              aria-hidden
              className={
                'h-1.5 flex-1 rounded-full ' +
                (lit ? 'bg-gradient-to-l from-amber-300 to-yellow-200' : 'bg-white/15')
              }
            />
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-2xl"
              aria-hidden
            >
              🏠
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {groups.map((g, gi) => {
              const ok = groupSatisfied(states, g);
              const closed = g.switches.filter((i) => states[i]).length;
              return (
                <div
                  key={gi}
                  data-testid={'group-' + gi}
                  data-kind={g.kind}
                  data-satisfied={ok ? 1 : 0}
                  className={
                    'rounded-xl px-2 py-1.5 ring-1 ' +
                    (ok ? 'bg-emerald-400/10 ring-emerald-300/40' : 'bg-white/5 ring-white/15')
                  }
                >
                  <p className="mb-1 flex items-center justify-between text-[10px] font-black leading-none">
                    <span className={ok ? 'text-emerald-200' : 'text-indigo-100/70'}>
                      {groupLabel(g.kind)}
                    </span>
                    <span className="tabular-nums text-indigo-100/50">
                      {g.kind === 'series'
                        ? closed + '/' + g.switches.length + ' 合上'
                        : '够一个就通'}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.switches.map((i) => {
                      const on = states[i] === true;
                      const bad = shake === i;
                      return (
                        <button
                          key={i}
                          type="button"
                          data-testid={'sw-' + i}
                          data-state={on ? 'on' : 'off'}
                          disabled={phase !== 'fix' || fixing}
                          onClick={() => flip(i)}
                          className={
                            'tap flex h-11 w-11 flex-col items-center justify-center rounded-lg text-[10px] font-black transition-all ' +
                            (bad
                              ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                              : on
                                ? 'bg-gradient-to-b from-emerald-300 to-emerald-500 text-emerald-950 shadow-[0_3px_0_#047857] active:translate-y-0.5'
                                : 'bg-white/10 text-indigo-100/50 shadow-[0_3px_0_rgba(0,0,0,0.35)] active:translate-y-0.5')
                          }
                        >
                          <span aria-hidden className="text-base leading-none">
                            {on ? '⚡' : '⭘'}
                          </span>
                          <span className="mt-0.5">{on ? '合' : '断'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {note ? (
          <p
            data-testid="circuit-note"
            className="mb-2 rounded-2xl bg-sky-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-sky-100 ring-1 ring-sky-200/30"
          >
            🔌 {note}
          </p>
        ) : null}

        <p
          data-testid="light-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-indigo-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'fix' && (
          <div
            data-testid="light-result"
            className="mt-2 rounded-2xl bg-[#eef2ff] px-4 py-3 text-center text-[#232a4a] shadow-[0_4px_0_#7a86b8]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 整条街都亮了！' : '🔌 电用完了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#5a6690]">
              {phase === 'won'
                ? '所有路灯都接通了，小电工今天可以收工。'
                : '拨错了几次，电量耗光了，攒够电再来修。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>
    </div>
  );
}
