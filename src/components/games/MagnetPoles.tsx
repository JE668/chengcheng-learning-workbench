'use client';

/**
 * 磁铁相吸相斥（magnet-poles）
 *
 * 一排磁铁，相邻两块之间贴着一张关系牌：相吸 / 相斥。
 * 每块磁铁都有 N / S 两端，孩子翻一块就换了朝向；
 * 每翻一下耗 1 格磁力，只有让整排更接近摆对的那一下算对，
 * 翻错了磁铁弹回原位，磁力已经花掉。第一块被台座锁死。
 *
 * 服务端权威：开局领种子 → 每翻一下 recordGameAction(['flip', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/magnet-poles 判分
 * （见 game-verify.verifyMagnetPoles）。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  LINK_LABEL,
  LINK_NOTE,
  MAGNET_BASE_SCORE,
  MAGNET_LEVELS,
  MAGNET_PERFECT_BONUS,
  MAGNET_STREAK_BONUS,
  MAGNET_WIN_POWER_BONUS,
  allLinked,
  buildMagnetRun,
  distanceToLinked,
  flipMagnet,
  linkOk,
  normalizeMagnetLevel,
  type LinkKind,
  type MagnetRound,
} from '@/lib/game-rules/magnet-poles';
import { focusRounds } from '@/lib/game-focus';
import { magnetTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261225;

type Phase = 'fix' | 'won' | 'lost';

const START_TIP = '关系牌写着相吸还是相斥，先看牌子，再翻磁铁。';

/** 台面上的固定陈设（保证首帧确定） */
const BENCH = ['🧲', '🔩', '⚙️', '🔧'];

/** 一块磁铁两端的颜色：N 极红、S 极蓝 */
function poleName(v: number): 'N' | 'S' {
  return v > 0 ? 'N' : 'S';
}

export default function MagnetPoles({ onFinish, level }: Props) {
  const lv = normalizeMagnetLevel(level);
  const cfg = MAGNET_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'magnet-poles',
    maxBattery: cfg.power,
    regen: 0,
    base: MAGNET_BASE_SCORE,
    bonusPerStreak: MAGNET_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<MagnetRound[]>(() =>
    focusRounds(buildMagnetRun(PREVIEW_SEED, lv), magnetTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [states, setStates] = useState<number[]>(() =>
    focusRounds(buildMagnetRun(PREVIEW_SEED, lv), magnetTag)[0].puzzle.initial.slice()
  );
  const [power, setPower] = useState(cfg.power);
  const [phase, setPhase] = useState<Phase>('fix');
  const [fixing, setFixing] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('fix');
  const roundsRef = useRef<MagnetRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const statesRef = useRef<number[]>(states);
  const powerRef = useRef(cfg.power);
  const fixingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const links = round ? round.puzzle.links : [];
  const locked = round ? round.puzzle.locked : [];
  const done = allLinked(states, links);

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
    const next = focusRounds(buildMagnetRun(seed, lv), magnetTag);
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
    const seed = getGameSeed('magnet-poles') ?? timeSeed();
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

  /** 摆好之后把「为什么吸/推」讲清楚 */
  function notesOf(current: MagnetRound): string {
    const kinds: LinkKind[] = [];
    for (const k of current.puzzle.links) {
      if (!kinds.includes(k)) kinds.push(k);
    }
    return kinds.map((k) => LINK_NOTE[k]).join(' ');
  }

  function failOut() {
    later(() => {
      goPhase('lost');
      later(finishRun, 700);
    }, 900);
  }

  function flip(idx: number) {
    if (phaseRef.current !== 'fix' || fixingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    const before = statesRef.current;
    if (idx < 0 || idx >= before.length) return;
    if (current.puzzle.locked.includes(idx)) {
      setTip('这块磁铁被台座锁住了，翻不动，换别的。');
      return;
    }
    recordGameAction(['flip', idx]);
    powerRef.current = Math.max(0, powerRef.current - 1);
    setPower(powerRef.current);
    const after = flipMagnet(before, idx);
    const need = distanceToLinked(before, current.puzzle.links, current.puzzle.locked);
    if (distanceToLinked(after, current.puzzle.links, current.puzzle.locked) >= need) {
      // 翻错了：整排没有更接近摆好，磁铁弹回原位；这一格磁力已经花掉。
      run.answer(false, magnetTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      setShake(idx);
      later(() => setShake(null), 460);
      setTip('翻过来反而更远了，磁铁弹回原位，白费一格磁力。');
      if (powerRef.current <= 0) failOut();
      return;
    }
    const gained = run.answer(true, magnetTag(round));
    sfxCorrect();
    bump('+' + gained);
    statesRef.current = after;
    setStates(after);
    if (!allLinked(after, current.puzzle.links)) {
      setTip(
        '又对上一点，还差 ' +
          distanceToLinked(after, current.puzzle.links, current.puzzle.locked) +
          ' 下就能整排摆好。'
      );
      if (powerRef.current <= 0) failOut();
      return;
    }
    // 这一排摆好了
    sfxStar();
    fixingRef.current = true;
    setFixing(true);
    setNote(notesOf(current));
    if (perfectRef.current) {
      run.bonus(MAGNET_PERFECT_BONUS);
      bump('+' + MAGNET_PERFECT_BONUS + ' 一次摆好');
      setTip('一次摆好，一格磁力都没浪费！');
    } else {
      setTip('整排都吸住 / 推开了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(powerRef.current * MAGNET_WIN_POWER_BONUS);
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
      setTip('下一排上场，重新看关系牌。');
    }, 800);
  }

  return (
    <div
      data-testid="magnet-poles"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#140b1c] text-fuchsia-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#5b2a6e_0%,#2a1440_52%,#140b1c_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(255,150,220,0.12),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-fuchsia-300/15 px-2 py-0.5 text-[10px] font-black text-fuchsia-100 ring-1 ring-fuchsia-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="power-count"
              data-count={power}
              className="flex items-center gap-0.5 text-[11px] font-black text-fuchsia-100/90"
            >
              {Array.from({ length: cfg.power }, (_, i) => (
                <span key={i} className={i < power ? '' : 'opacity-25 grayscale'}>
                  🧲
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {power}/{cfg.power}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-fuchsia-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="puzzle-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="magnet-score"
              className="relative flex items-center gap-1 rounded-full bg-fuchsia-300/15 px-2.5 py-1 text-sm font-black text-fuchsia-100"
            >
              <span aria-hidden>✨</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-fuchsia-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        {/* ── 提示卡 ───────────────────────────────────── */}
        <div
          data-testid="magnet-prompt"
          className={
            'mb-2 rounded-2xl bg-[#fdeefc] px-3 py-2 text-[#3b1d3a] shadow-[0_3px_0_#a86ba0]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#8a5a86]">
            {BENCH[roundIdx % BENCH.length]} 第 {Math.min(roundIdx + 1, rounds.length)} 排磁铁
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 磁铁台面 ─────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/35 px-2 py-3 ring-1 ring-white/10">
          <div className="flex flex-wrap items-center justify-center gap-y-2">
            {states.map((v, i) => {
              const isLocked = locked.includes(i);
              const bad = shake === i;
              return (
                <div key={i} className="flex items-center">
                  {i > 0 ? (
                    <span
                      data-testid={'link-' + (i - 1)}
                      data-kind={links[i - 1]}
                      data-ok={linkOk(states[i - 1], v, links[i - 1]) ? 1 : 0}
                      className={
                        'mx-0.5 flex min-w-[2.6rem] flex-col items-center rounded-lg px-1 py-0.5 text-[9px] font-black leading-none ring-1 ' +
                        (linkOk(states[i - 1], v, links[i - 1])
                          ? 'bg-emerald-400/15 text-emerald-100 ring-emerald-300/40'
                          : 'bg-white/5 text-fuchsia-100/60 ring-white/15')
                      }
                    >
                      <span aria-hidden className="text-xs">
                        {links[i - 1] === 'attract' ? '🧲' : '💥'}
                      </span>
                      <span>{LINK_LABEL[links[i - 1]]}</span>
                    </span>
                  ) : null}
                  <button
                    type="button"
                    data-testid={'magnet-' + i}
                    data-polarity={poleName(v)}
                    data-locked={isLocked ? 1 : 0}
                    disabled={phase !== 'fix' || fixing || isLocked}
                    onClick={() => flip(i)}
                    className={
                      'tap relative flex h-12 w-[3.4rem] items-center justify-center overflow-hidden rounded-lg text-[10px] font-black transition-all ' +
                      (bad
                        ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                        : 'shadow-[0_3px_0_rgba(0,0,0,0.4)] active:translate-y-0.5')
                    }
                  >
                    {bad ? (
                      <span aria-hidden className="text-xl">
                        🧲
                      </span>
                    ) : (
                      <>
                        <span
                          aria-hidden
                          className={
                            'absolute inset-y-0 left-0 w-1/2 ' +
                            (poleName(-v) === 'N'
                              ? 'bg-gradient-to-b from-rose-400 to-rose-600'
                              : 'bg-gradient-to-b from-sky-400 to-sky-600')
                          }
                        />
                        <span
                          aria-hidden
                          className={
                            'absolute inset-y-0 right-0 w-1/2 ' +
                            (poleName(v) === 'N'
                              ? 'bg-gradient-to-b from-rose-400 to-rose-600'
                              : 'bg-gradient-to-b from-sky-400 to-sky-600')
                          }
                        />
                        <span className="relative z-10 flex w-full items-center justify-between px-1.5 text-[11px] text-white drop-shadow">
                          <span>{poleName(-v)}</span>
                          <span>{poleName(v)}</span>
                        </span>
                      </>
                    )}
                    {isLocked ? (
                      <span aria-hidden className="absolute -top-0.5 right-0 text-[9px]">
                        🔒
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-center text-[10px] font-bold text-fuchsia-100/60">
            {done ? '整排都对上了！' : '点一块磁铁翻个面，让它更接近摆好'}
          </p>
        </div>

        {note ? (
          <p
            data-testid="magnet-note"
            className="mb-2 rounded-2xl bg-fuchsia-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-fuchsia-100 ring-1 ring-fuchsia-200/30"
          >
            🧲 {note}
          </p>
        ) : null}

        <p
          data-testid="magnet-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-fuchsia-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'fix' && (
          <div
            data-testid="magnet-result"
            className="mt-2 rounded-2xl bg-[#fdeefc] px-4 py-3 text-center text-[#3b1d3a] shadow-[0_4px_0_#a86ba0]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 整箱磁铁都摆好了！' : '🧲 磁力用完了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#8a5a86]">
              {phase === 'won'
                ? '每一排都吸住、推开对了，小工程师可以收工。'
                : '翻错了几次，磁力耗光了，攒够磁力再来摆。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>
    </div>
  );
}
