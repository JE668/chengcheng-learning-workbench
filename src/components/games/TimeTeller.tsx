'use client';

/**
 * 时间问答（time-teller）
 *
 * 每一轮给出几张「事件卡」（每张写着时刻 + 一件事），
 * 孩子要按一天的先后顺序，从最早的时刻开始依次点卡片：
 * 点对了卡片飞到时间轴的下一格，点错了卡片抖一下、沙漏漏一格。
 * 沙漏漏光这一局结束；一轮里一次都没点错额外给「完美排序」奖励。
 *
 * 服务端权威：开局领种子 → 每点一张卡 recordGameAction(['card', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/time-teller 判分
 * （见 game-verify.verifyTimeTeller）。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  TELLER_BASE_SCORE,
  TELLER_LEVELS,
  TELLER_PERFECT_BONUS,
  TELLER_STREAK_BONUS,
  TELLER_WIN_SAND_BONUS,
  buildTellerRun,
  cardText,
  normalizeTellerLevel,
  periodOf,
  sortedIds,
  type TellerRound,
} from '@/lib/game-rules/time-teller';
import { focusRounds } from '@/lib/game-focus';
import { tellerTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261225;

type Phase = 'sort' | 'won' | 'lost';

const START_TIP = '从最早的时刻开始，按一天的先后依次点卡片。点错了沙漏会漏一格。';

/** 天空的固定景物（保证首帧确定） */
const SKY = ['🌅', '☀️', '🌇', '🌙'];

export default function TimeTeller({ onFinish, level }: Props) {
  const lv = normalizeTellerLevel(level);
  const cfg = TELLER_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'time-teller',
    maxBattery: cfg.sand,
    regen: 0,
    base: TELLER_BASE_SCORE,
    bonusPerStreak: TELLER_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<TellerRound[]>(() =>
    focusRounds(buildTellerRun(PREVIEW_SEED, lv), tellerTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [placed, setPlaced] = useState<string[]>([]);
  const [sand, setSand] = useState(cfg.sand);
  const [phase, setPhase] = useState<Phase>('sort');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState<string | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('sort');
  const roundsRef = useRef<TellerRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const placedRef = useRef<string[]>([]);
  const sandRef = useRef(cfg.sand);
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
    const next = focusRounds(buildTellerRun(seed, lv), tellerTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    placedRef.current = [];
    sandRef.current = cfg.sand;
    busyRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPlaced([]);
    setSand(cfg.sand);
    setBusy(false);
    setShake(null);
    setPop(null);
    setNote(null);
    setTip(START_TIP);
    goPhase('sort');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('time-teller') ?? timeSeed();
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

  /** 一轮排完：把「这一轮从几点到几点」讲清楚 */
  function noteOf(current: TellerRound): string {
    const ids = sortedIds(current);
    const first = current.cards.find((c) => c.id === ids[0]);
    const last = current.cards.find((c) => c.id === ids[ids.length - 1]);
    if (!first || !last) return '';
    return (
      '这一轮从「' +
      periodOf(first.hour) +
      ' ' +
      cardText(first, false) +
      ' ' +
      first.label +
      '」排到「' +
      periodOf(last.hour) +
      ' ' +
      cardText(last, false) +
      ' ' +
      last.label +
      '」。'
    );
  }

  function place(idx: number) {
    if (phaseRef.current !== 'sort' || busyRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current || idx < 0 || idx >= current.rack.length) return;
    const id = current.rack[idx];
    if (placedRef.current.includes(id)) return;
    recordGameAction(['card', idx]);
    const want = sortedIds(current)[placedRef.current.length];
    if (id !== want) {
      // 点错了：卡片留在架子上，沙漏漏一格
      run.answer(false, tellerTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      sandRef.current = Math.max(0, sandRef.current - 1);
      setSand(sandRef.current);
      setShake(id);
      later(() => setShake(null), 460);
      const wrongCard = current.cards.find((c) => c.id === id);
      setTip(
        wrongCard
          ? '「' + wrongCard.label + '」还没轮到它：先点比它更早的时刻，沙漏漏了一格。'
          : '顺序不对，沙漏漏了一格。'
      );
      if (sandRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, tellerTag(round));
    sfxCorrect();
    bump('+' + gained);
    placedRef.current = [...placedRef.current, id];
    setPlaced(placedRef.current);
    if (placedRef.current.length < current.cards.length) {
      setTip('排对了！下一个该点比它更晚的时刻。');
      return;
    }
    // 这一轮排完了
    sfxStar();
    busyRef.current = true;
    setBusy(true);
    setNote(noteOf(current));
    if (perfectRef.current) {
      run.bonus(TELLER_PERFECT_BONUS);
      bump('+' + TELLER_PERFECT_BONUS + ' 一次排对');
      setTip('一次都没点错，沙漏一点都没漏！');
    } else {
      setTip('这一轮排好了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(sandRef.current * TELLER_WIN_SAND_BONUS);
        finishRun();
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    later(() => {
      setRoundIdx(roundIdxRef.current);
      placedRef.current = [];
      setPlaced([]);
      busyRef.current = false;
      perfectRef.current = true;
      setBusy(false);
      setShake(null);
      setNote(null);
      setTip('新一轮卡片来了，还是从最早的时刻开始。');
    }, 800);
  }

  const filled = placed.map((id) => round?.cards.find((c) => c.id === id));

  return (
    <div
      data-testid="time-teller"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#141028] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#3a2a6a_0%,#221a45_52%,#141028_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(253,224,120,0.12),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="sand-count"
              data-count={sand}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.sand }, (_, i) => (
                <span key={i} className={i < sand ? '' : 'opacity-25 grayscale'}>
                  ⏳
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {sand}/{cfg.sand}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="round-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="teller-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>⏰</span>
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

        {/* ── 提示卡 ───────────────────────────────────── */}
        <div
          data-testid="teller-prompt"
          className={
            'mb-2 rounded-2xl bg-[#fff4dc] px-3 py-2 text-[#3a2a10] shadow-[0_3px_0_#c99a4a]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <p className="text-[10px] font-black tracking-[0.2em] text-[#8a6a30]">
            {SKY[roundIdx % SKY.length]} 第 {Math.min(roundIdx + 1, rounds.length)} 轮
          </p>
          <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
        </div>

        {/* ── 时间轴 ───────────────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/30 px-2 py-2 ring-1 ring-white/10">
          <p className="mb-1 text-[10px] font-black tracking-[0.2em] text-amber-100/60">
            🕰️ 从早到晚
          </p>
          <div data-testid="timeline" className="flex flex-wrap items-stretch gap-1.5">
            {Array.from({ length: cfg.size }, (_, i) => {
              const card = filled[i];
              return (
                <div
                  key={i}
                  data-testid={'slot-' + i}
                  data-filled={card ? 1 : 0}
                  className={
                    'flex min-w-[4.2rem] flex-1 flex-col items-center justify-center rounded-xl px-1.5 py-1.5 ring-1 ' +
                    (card
                      ? 'bg-gradient-to-b from-amber-200 to-amber-400 text-[#3a2a10] ring-amber-100/50'
                      : 'bg-white/5 text-amber-100/40 ring-white/15')
                  }
                >
                  <span aria-hidden className="text-lg leading-none">
                    {card ? card.emoji : '❔'}
                  </span>
                  <span className="mt-0.5 text-[10px] font-black leading-tight">
                    {card ? card.label : '第 ' + (i + 1) + ' 个'}
                  </span>
                  <span className="text-[10px] font-bold tabular-nums opacity-80">
                    {card ? cardText(card, false) : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 卡片架 ───────────────────────────────────── */}
        <div data-testid="rack" className="mb-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {round
            ? round.rack.map((id, idx) => {
                const card = round.cards.find((c) => c.id === id);
                if (!card) return null;
                const used = placed.includes(id);
                const bad = shake === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={'card-' + idx}
                    data-card={id}
                    data-used={used ? 1 : 0}
                    disabled={used || phase !== 'sort' || busy}
                    onClick={() => place(idx)}
                    className={
                      'tap flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-all ' +
                      (bad
                        ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                        : used
                          ? 'bg-white/10 text-amber-100/25'
                          : 'bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2408] shadow-[0_3px_0_#8a6a2d] active:translate-y-0.5')
                    }
                  >
                    <span aria-hidden className="text-xl leading-none">
                      {card.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-black leading-tight">
                        {card.label}
                      </span>
                      <span className="block text-[11px] font-bold leading-tight tabular-nums opacity-80">
                        {cardText(card, cfg.spoken)}
                      </span>
                    </span>
                    {used ? <span className="text-[10px] font-black">✓</span> : null}
                  </button>
                );
              })
            : null}
        </div>

        {note ? (
          <p
            data-testid="teller-note"
            className="mb-2 rounded-2xl bg-amber-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-amber-100 ring-1 ring-amber-200/30"
          >
            🕰️ {note}
          </p>
        ) : null}

        <p
          data-testid="teller-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-amber-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'sort' && (
          <div
            data-testid="teller-result"
            className="mt-2 rounded-2xl bg-[#fff4dc] px-4 py-3 text-center text-[#3a2a10] shadow-[0_4px_0_#c99a4a]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 一天的顺序全排好了！' : '⏳ 沙漏漏光了…'}
            </p>
            <p className="mt-0.5 text-xs font-bold text-[#8a6a30]">
              {phase === 'won'
                ? '从起床到睡觉，你都能排出先后了。'
                : '点错了几次，沙漏漏光了，把顺序再想一遍再来。'}
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">{run.score} 分</p>
          </div>
        )}
      </div>
    </div>
  );
}
