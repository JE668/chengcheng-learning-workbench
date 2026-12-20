'use client';

/**
 * 声调滑梯（tone-slide）
 *
 * 四声就是滑梯的四级台阶：一声平、二声升、三声降升、四声降。
 * 每轮给一个词语和一个汉字（不给带调拼音），孩子把音节小车停到对的台阶上。
 * 停错一次滑梯油少一格，油用光就收工；一趟不错有完美奖励，收工按剩油加分。
 *
 * 服务端权威：开局领种子 → 每次停车 recordGameAction(['slide', 声调]) →
 * 结束时服务端按同一种子重放 game-rules/tone-slide 判分。
 */
import { useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { speakZh } from '@/lib/speak';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { useDropDrag } from '@/lib/use-drop-drag';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  TONE_BASE_SCORE,
  TONE_LEVELS,
  TONE_MARKS,
  TONE_NAMES,
  TONE_PERFECT_BONUS,
  TONE_STEPS,
  TONE_STREAK_BONUS,
  TONE_WIN_LUBE_BONUS,
  buildToneRun,
  normalizeToneLevel,
  type ToneLevel,
  type ToneRound,
} from '@/lib/game-rules/tone-slide';
import { focusRounds } from '@/lib/game-focus';
import { slideTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261229;
const START_TIP = '按住小车拖到一级台阶上；不方便拖就先点小车，再点台阶。';
/** 台阶高度：一声最矮，四声最高 */
const STEP_H = [44, 58, 72, 86];
type Phase = 'slide' | 'won' | 'lost';

export default function ToneSlide({ onFinish, level }: Props) {
  const lv = normalizeToneLevel(level);
  const cfg = TONE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'tone-slide',
    maxBattery: cfg.lube,
    regen: 0,
    base: TONE_BASE_SCORE,
    bonusPerStreak: TONE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ToneRound[]>(() =>
    focusRounds(buildToneRun(PREVIEW_SEED, lv), slideTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [lube, setLube] = useState(cfg.lube);
  const [phase, setPhase] = useState<Phase>('slide');
  const [picked, setPicked] = useState(false);
  const [landed, setLanded] = useState<ToneLevel | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('slide');
  const roundsRef = useRef<ToneRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const lubeRef = useRef(cfg.lube);
  const runningRef = useRef(false);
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
    const next = focusRounds(buildToneRun(seed, lv), slideTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    lubeRef.current = cfg.lube;
    runningRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setLube(cfg.lube);
    setPicked(false);
    setLanded(null);
    setShake(null);
    setPop(null);
    setTip(START_TIP);
    goPhase('slide');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('tone-slide') ?? timeSeed();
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

  function hear() {
    if (!round) return;
    try {
      speakZh(round.card.word);
    } catch {
      /* 没装语音也能玩，静默降级 */
    }
  }

  /** 把小车停到第 tone 级台阶 */
  function slide(tone: number) {
    if (phaseRef.current !== 'slide' || runningRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (tone < 1 || tone > 4) return;
    setPicked(false);
    const t = tone as ToneLevel;
    if (t !== current.card.tone) {
      // 停错台阶：油少一格，小车退回起点，孩子还能再试。
      recordGameAction(['slide', t]);
      run.answer(false, slideTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      lubeRef.current = Math.max(0, lubeRef.current - 1);
      setLube(lubeRef.current);
      setShake(t);
      later(() => setShake(null), 460);
      setTip(
        '这一级不对：读「' + current.card.word + '」听一听，再想想是平、是升、是降升、还是降。'
      );
      if (lubeRef.current <= 0) failOut();
      return;
    }
    recordGameAction(['slide', t]);
    const gained = run.answer(true, slideTag(round));
    sfxCorrect();
    bump('+' + gained);
    runningRef.current = true;
    setLanded(t);
    setTip('停对了：' + TONE_NAMES[t] + '（' + current.card.base + TONE_MARKS[t] + '）。');
    const isLast = roundIdxRef.current >= roundsRef.current.length - 1;
    later(() => {
      if (perfectRef.current) {
        run.bonus(TONE_PERFECT_BONUS);
        bump('+' + TONE_PERFECT_BONUS + ' 完美');
      }
      if (isLast) {
        goPhase('won');
        const left = lubeRef.current;
        later(() => {
          run.bonus(left * TONE_WIN_LUBE_BONUS);
          finishRun();
        }, 800);
        return;
      }
      roundIdxRef.current += 1;
      perfectRef.current = true;
      setRoundIdx(roundIdxRef.current);
      setLanded(null);
      runningRef.current = false;
      setTip('下一趟：听一听词语，再停小车。');
    }, 900);
  }

  const drag = useDropDrag({
    onDrop: (_payload, el) => {
      const raw = el.getAttribute('data-drop') ?? '';
      slide(Number(raw.replace('step-', '')));
    },
  });

  return (
    <div
      data-testid="tone-slide"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0d2b33] text-teal-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_50%_0%,#2a6f74_0%,#123f47_45%,#0d2b33_100%)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-teal-200/15 px-2 py-0.5 text-[10px] font-black text-teal-100 ring-1 ring-teal-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="lube-count"
              data-count={lube}
              className="flex items-center gap-0.5 text-[11px] font-black text-teal-100/90"
            >
              {Array.from({ length: cfg.lube }, (_, i) => (
                <span key={i} className={i < lube ? '' : 'opacity-25 grayscale'}>
                  🛢️
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {lube}/{cfg.lube}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-teal-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="tone-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="tone-score"
              className="relative flex items-center gap-1 rounded-full bg-teal-200/15 px-2.5 py-1 text-sm font-black text-teal-100"
            >
              <span aria-hidden>🛝</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-teal-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="tone-prompt"
          className="mb-2 flex items-center gap-2 rounded-2xl bg-[#fff6df] px-3 py-2 text-[#22343a] shadow-[0_3px_0_#9fb7a8]"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black tracking-[0.2em] text-[#6b8a7a]">
              🛝 第 {Math.min(roundIdx + 1, rounds.length)} 趟
            </p>
            <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
          </div>
          <button
            type="button"
            data-testid="hear-btn"
            onClick={hear}
            className="shrink-0 rounded-xl bg-[#22343a] px-2.5 py-2 text-lg leading-none text-amber-100 shadow-[0_2px_0_#0d1c20] active:translate-y-[1px]"
            aria-label="听一听这个词"
          >
            🔊
          </button>
        </div>

        {/* ── 滑梯：四级台阶 ─────────────────────────── */}
        <div className="mb-2 rounded-2xl bg-black/25 px-2 pb-2 pt-1 ring-1 ring-white/10">
          <p className="mb-1 text-[10px] font-black tracking-[0.18em] text-teal-100/60">
            声调滑梯 · 按住小车拖到台阶上
          </p>
          <div className="flex items-end justify-center gap-1.5">
            {TONE_STEPS.map((step, i) => {
              const tone = step.tone;
              const isLanded = landed === tone;
              const bad = shake === tone;
              return (
                <button
                  key={tone}
                  type="button"
                  data-testid={'step-' + tone}
                  data-drop={'step-' + tone}
                  data-tone={tone}
                  data-landed={isLanded ? 1 : 0}
                  onClick={() => {
                    if (drag.consumeClick()) return;
                    slide(tone);
                  }}
                  className={
                    'flex flex-1 flex-col items-center justify-end rounded-t-xl rounded-b-md px-1 pb-1 pt-1 text-[#22343a] transition-all ' +
                    (isLanded
                      ? 'bg-gradient-to-b from-[#ffe9a8] to-[#f0b95c] ring-2 ring-amber-200'
                      : picked
                        ? 'border-2 border-dashed border-teal-200/80 bg-[#e9f4ea]/85'
                        : 'bg-[#e9f4ea]/70') +
                    (bad ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
                  }
                  style={{ minHeight: STEP_H[i] }}
                  aria-label={TONE_NAMES[tone] + '：' + step.hint}
                >
                  <span className="text-base font-black leading-none">{TONE_MARKS[tone]}</span>
                  <span className="mt-0.5 text-[10px] font-black">{step.shape}</span>
                  <span className="mt-0.5 text-[9px] font-bold text-[#4b6a5c]">
                    {TONE_NAMES[tone]}
                  </span>
                  {isLanded ? <span className="mt-0.5 text-lg leading-none">🛷</span> : null}
                </button>
              );
            })}
          </div>
          <div className="mt-0.5 h-1.5 rounded-full bg-[#e9f4ea]/45" aria-hidden />
        </div>

        {/* ── 音节小车 ───────────────────────────────── */}
        <div className="mb-2 flex items-center justify-center">
          <button
            type="button"
            data-testid="car"
            aria-pressed={picked}
            onPointerDown={(e) => {
              if (!round) return;
              drag.begin('car', round.card.char + ' ' + round.card.base, e);
            }}
            onClick={() => {
              if (drag.consumeClick()) return;
              setPicked((cur) => !cur);
              setTip('小车拿起来了，点一级台阶把它放下去。');
            }}
            className={
              'flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#fff6d8] to-[#f0c46a] px-4 py-2 text-[#2a2410] shadow-[0_4px_0_#9a7430] transition-transform ' +
              (picked ? 'scale-[1.04] ring-2 ring-teal-200' : 'active:translate-y-[1px]')
            }
          >
            <span aria-hidden className="text-xl leading-none">
              🛷
            </span>
            <span className="flex flex-col items-start leading-tight">
              <span className="text-lg font-black">{round ? round.card.char : ''}</span>
              <span className="text-[11px] font-bold text-[#6b5a2a]">
                {round ? round.card.base + ' · 第几声？' : ''}
              </span>
            </span>
          </button>
        </div>

        <p
          data-testid="tone-tip"
          className="min-h-[2.1rem] rounded-xl bg-black/25 px-2.5 py-1 text-[11px] font-bold leading-snug text-teal-50/85 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'slide' ? (
          <p
            data-testid="tone-result"
            className="mt-2 rounded-xl bg-[#fff6df] px-3 py-2 text-center text-sm font-black text-[#22343a]"
          >
            {phase === 'won'
              ? '🛝 滑梯收工！剩 ' + lube + ' 格油，每格 ' + TONE_WIN_LUBE_BONUS + ' 分。'
              : '😵 滑梯卡住了：油用光了，听一听再滑。'}
          </p>
        ) : null}
      </div>

      {drag.ghost ? (
        <span
          data-testid="drag-ghost"
          aria-hidden
          className="pointer-events-none fixed z-50 flex w-[4.4rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-b from-[#fff6d8] to-[#f0c46a] px-1 py-1.5 text-sm font-black text-[#2a2410] shadow-lg ring-2 ring-amber-200"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
        >
          {drag.ghost.text}
        </span>
      ) : null}
    </div>
  );
}
