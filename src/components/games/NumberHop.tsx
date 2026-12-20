'use client';

/**
 * 数轴跳格子（number-hop）
 *
 * 青蛙站在数轴的 0 上，手里是一叠「往前跳几格」的卡片。挑卡片一路跳到站牌数字上：
 * 正好落到站点就进下一站，跳过头就掉进河里（废一次跳数），用过的卡片不能再用。
 *
 * 服务端权威：开局领种子 → 每跳一步 recordGameAction(['hop', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/number-hop 判分（见 game-verify.verifyNumberHop）。
 * 刻意不使用萌可元素：这是青蛙的池塘，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  HOP_BASE_SCORE,
  HOP_LEVELS,
  HOP_PERFECT_BONUS,
  HOP_STREAK_BONUS,
  HOP_WIN_HOP_BONUS,
  buildHopRun,
  normalizeHopLevel,
  type HopRound,
  hopTag,
} from '@/lib/game-rules/number-hop';
import { readFocusTag } from '@/lib/game-focus';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261221;

type Phase = 'hop' | 'won' | 'lost';

/** 池塘边的装饰（固定值，保证首帧确定） */
const SCENERY = ['🌿', '🪷', '🦆', '🌾'];

export default function NumberHop({ onFinish, level }: Props) {
  const lv = normalizeHopLevel(level);
  const cfg = HOP_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'number-hop',
    maxBattery: cfg.hops,
    regen: 0,
    base: HOP_BASE_SCORE,
    bonusPerStreak: HOP_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<HopRound[]>(() =>
    buildHopRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [pos, setPos] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [hops, setHops] = useState(cfg.hops);
  const [phase, setPhase] = useState<Phase>('hop');
  const [riding, setRiding] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('看看站牌上的数字，挑卡片往前跳，正好落到就进下一站。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('hop');
  const roundsRef = useRef<HopRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const posRef = useRef(0);
  const usedRef = useRef<number[]>([]);
  const hopsRef = useRef(cfg.hops);
  const ridingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const target = round ? round.target : 0;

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
    const next = buildHopRun(seed, lv, readFocusTag());
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    posRef.current = 0;
    usedRef.current = [];
    hopsRef.current = cfg.hops;
    ridingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPos(0);
    setUsed([]);
    setHops(cfg.hops);
    setRiding(false);
    setShake(null);
    setPop(null);
    setTip('看看站牌上的数字，挑卡片往前跳，正好落到就进下一站。');
    goPhase('hop');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('number-hop') ?? timeSeed();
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

  function nextStation() {
    ridingRef.current = false;
    perfectRef.current = true;
    setRiding(false);
    setShake(null);
    setTip('新站牌来了，看看这次要跳到几。');
  }

  function place(idx: number) {
    if (phaseRef.current !== 'hop' || ridingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (usedRef.current.includes(idx)) return;
    const step = current.cards[idx];
    if (step === undefined) return;
    const next = posRef.current + step;
    recordGameAction(['hop', idx]);
    if (next > current.target) {
      run.answer(false, hopTag(current));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      hopsRef.current = Math.max(0, hopsRef.current - 1);
      setHops(hopsRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '往前 ' + step + ' 格就冲过头掉河里了！废一次跳数，青蛙还站在 ' + posRef.current + '。'
      );
      if (hopsRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, hopTag(current));
    sfxCorrect();
    bump('+' + gained);
    usedRef.current = usedRef.current.concat([idx]);
    posRef.current = next;
    setUsed(usedRef.current);
    setPos(next);
    if (next !== current.target) {
      setTip('跳到 ' + next + ' 了，还差 ' + (current.target - next) + ' 格。');
      return;
    }
    // 正好落到站牌：整站没跳过头才给完美分
    sfxStar();
    ridingRef.current = true;
    setRiding(true);
    if (perfectRef.current) {
      run.bonus(HOP_PERFECT_BONUS);
      bump('+' + HOP_PERFECT_BONUS + ' 完美');
      setTip('正好落到 ' + current.target + '！一次都没跳过头。');
    } else {
      setTip('落到 ' + current.target + ' 了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(hopsRef.current * HOP_WIN_HOP_BONUS);
        finishRun();
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    posRef.current = 0;
    usedRef.current = [];
    later(() => {
      setRoundIdx(roundIdxRef.current);
      setPos(0);
      setUsed([]);
      nextStation();
    }, 700);
  }

  const pct = target > 0 ? Math.min(100, Math.max(0, (pos / target) * 100)) : 0;
  const ticks = Array.from({ length: target + 1 }, (_, i) => i);
  const showLabel = (i: number) => target <= 18 || i === 0 || i === target || i % 2 === 0;

  return (
    <div
      data-testid="number-hop"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0d2a2b] text-teal-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#1f6b5e_0%,#13403c_48%,#0d2a2b_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(90,220,180,0.18),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-teal-300/15 px-2 py-0.5 text-[10px] font-black text-teal-100 ring-1 ring-teal-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="hop-count"
              data-count={hops}
              className="flex items-center gap-0.5 text-[11px] font-black text-teal-100/90"
            >
              {Array.from({ length: cfg.hops }, (_, i) => (
                <span key={i} className={i < hops ? '' : 'opacity-25 grayscale'}>
                  🍃
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {hops}/{cfg.hops}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-teal-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="station-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="hop-score"
              className="relative flex items-center gap-1 rounded-full bg-teal-300/15 px-2.5 py-1 text-sm font-black text-teal-100"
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

        {/* ── 站牌 ─────────────────────────────────────── */}
        <div
          data-testid="station"
          className={
            'mb-2 flex items-center justify-between gap-3 rounded-2xl bg-[#fff4dc] px-3 py-2 text-[#3a2408] shadow-[0_3px_0_#a9773a]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <div className="min-w-0">
            <p className="text-[10px] font-black tracking-[0.2em] text-[#a9773a]">
              第 {Math.min(roundIdx + 1, rounds.length)} 站
            </p>
            <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
          </div>
          <div className="shrink-0 text-center">
            <span className="block text-[9px] font-black text-[#a9773a]">站牌</span>
            <span className="block text-3xl font-black tabular-nums text-[#0f766e]">{target}</span>
          </div>
        </div>

        {/* ── 数轴 ─────────────────────────────────────── */}
        <div
          data-testid="number-line"
          className="relative mb-1 overflow-hidden rounded-2xl bg-black/25 px-2 pt-9 pb-6 ring-1 ring-white/10"
        >
          <span className="absolute left-2 top-1.5 text-[10px] font-black text-teal-100/70">
            🐸 现在站在 <span className="tabular-nums">{pos}</span> / {target}
          </span>
          <span className="absolute right-2 top-1.5 text-[10px] font-black text-teal-100/70">
            {SCENERY[roundIdx % SCENERY.length]}
          </span>
          <div className="relative h-14">
            {/* 轨道 */}
            <span
              aria-hidden
              className="absolute left-0 right-0 top-9 h-1 rounded-full bg-gradient-to-r from-teal-300/30 via-teal-200/50 to-teal-300/30"
            />
            {/* 刻度 */}
            {ticks.map((i) => (
              <span
                key={i}
                data-testid={'tick-' + i}
                className="absolute top-6 flex w-6 -translate-x-1/2 flex-col items-center"
                style={{ left: (i / Math.max(1, target)) * 100 + '%' }}
              >
                <span
                  className={
                    'h-4 w-0.5 rounded-full ' + (i === target ? 'bg-amber-300' : 'bg-white/35')
                  }
                />
                <span
                  className={
                    'mt-0.5 text-[9px] font-black tabular-nums ' +
                    (i === target ? 'text-amber-200' : 'text-white/55')
                  }
                >
                  {showLabel(i) ? i : ''}
                </span>
              </span>
            ))}
            {/* 青蛙 */}
            <span
              data-testid="frog"
              data-pos={pos}
              className={
                'absolute top-0 -translate-x-1/2 text-2xl transition-all duration-300 ' +
                (shake !== null ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
              }
              style={{ left: pct + '%' }}
            >
              🐸
            </span>
          </div>
        </div>

        {/* ── 卡片 ─────────────────────────────────────── */}
        <div data-testid="cards" className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(round ? round.cards : []).map((v, i) => {
            const done = used.includes(i);
            const bad = shake === i;
            return (
              <button
                key={i}
                type="button"
                data-testid={'card-' + i}
                data-value={v}
                data-used={done ? 1 : 0}
                disabled={done || phase !== 'hop' || riding}
                onClick={() => place(i)}
                className={
                  'tap relative flex flex-col items-center justify-center rounded-xl py-2 font-black shadow-[0_3px_0_#8a5a2d] transition-all ' +
                  (done
                    ? 'bg-white/10 text-white/30 shadow-none'
                    : bad
                      ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                      : 'bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2408] active:translate-y-0.5')
                }
              >
                <span className="text-[10px] opacity-70">往前跳</span>
                <span className="text-xl tabular-nums leading-none">{v}</span>
                <span className="text-[9px] opacity-70">格</span>
              </button>
            );
          })}
        </div>

        <p
          data-testid="hop-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/25 px-3 py-2 text-xs font-bold leading-snug text-teal-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'hop' && (
          <div
            data-testid="hop-result"
            className="mt-2 rounded-2xl bg-[#fff4dc] px-4 py-3 text-center text-[#3a2408] shadow-[0_4px_0_#a9773a]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 全部到站！' : '💧 跳数用完了…'}
            </p>
            <p className="mt-1 text-sm font-bold">
              {phase === 'won'
                ? '青蛙跳到了最后一站的荷叶上，剩下 ' + hops + ' 次跳数。'
                : '这一趟在 ' + pos + ' 格上岸，下次挑小一点的卡片试试。'}
            </p>
            <p className="mt-1 text-xs text-[#a9773a]">本局得分 {run.score}</p>
          </div>
        )}
      </div>
    </div>
  );
}
