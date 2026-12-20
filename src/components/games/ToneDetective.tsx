'use client';

/**
 * 声调烤炉（tone-detective）
 *
 * 烘焙坊的第二条线：孩子是面包师，听一个字，判断它是第几声，
 * 把面团放进对应火候的烤炉——一声平着念、二声往上扬、三声先降再升、
 * 四声一路往下。每个炉子按钮上都画着五度标记法的声调曲线，答案看得见。
 *
 * 服务端权威：开局领种子 → 每放一个炉子 recordGameAction(['oven', 声调]) →
 * 结束时服务端按同一种子重放 game-rules/tone-detective 判分（见 verifyToneDetective）。
 * 刻意不使用萌可元素：这是街角面包房，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { speakPinyin } from '@/lib/speak';
import { MATCH_THRESHOLD } from '@/lib/pitch-tone';
import { PitchMeter, type PitchResult } from '@/components/machines/PitchMeter';
import {
  TONE_BASE_SCORE,
  TONE_BAKE_LEVELS,
  TONE_PERFECT_BONUS,
  TONE_STREAK_BONUS,
  TONE_WIN_BURN_BONUS,
  TONES,
  buildToneBakeRun,
  normalizeToneLevel,
  type ToneBakeRound,
  toneTag,
} from '@/lib/game-rules/tone-detective';
import { readFocusTag } from '@/lib/game-focus';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

/** 首帧占位种子：SSR 与客户端首帧必须一致，挂载后再换成真种子 */
const PREVIEW_SEED = 20261220;

type Phase = 'bake' | 'won' | 'lost';

/** 点单的顾客（固定顺序轮换，保证首帧确定） */
const CUSTOMERS = ['👩‍🍳', '🧒', '👴', '👩', '🐻'];

/** 四个炉子上的声调曲线（五度标记法，横 26 纵 18 的坐标系） */
const CONTOURS: Record<number, string> = {
  1: 'M2 9 L26 9',
  2: 'M2 15 L26 3',
  3: 'M2 7 Q7 20 26 4',
  4: 'M2 3 L26 15',
};

/** 音高曲线的形状说法（给孩子的词，不是声调学名） */
const SHAPE_TEXT: Record<number, string> = {
  1: '又高又平',
  2: '往上扬',
  3: '先降再升',
  4: '一路往下',
};

export default function ToneDetective({ onFinish, level }: Props) {
  const lv = normalizeToneLevel(level);
  const cfg = TONE_BAKE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'tone-detective',
    maxBattery: cfg.burns,
    regen: 0,
    base: TONE_BASE_SCORE,
    bonusPerStreak: TONE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ToneBakeRound[]>(() =>
    buildToneBakeRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [idx, setIdx] = useState(0);
  const [burns, setBurns] = useState(cfg.burns);
  const [phase, setPhase] = useState<Phase>('bake');
  const [feedback, setFeedback] = useState<{ ok: boolean; tone: number } | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('先点 🔊 听一听，再判断这是第几声。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('bake');
  const roundsRef = useRef<ToneBakeRound[]>(rounds);
  const idxRef = useRef(0);
  const burnsRef = useRef(cfg.burns);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];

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

  function speakWord() {
    const w = roundsRef.current[idxRef.current]?.word;
    if (!w) return;
    try {
      speakPinyin(w.syl, w.tone, w.han);
    } catch {
      /* 没有语音环境就只靠曲线提示，不影响作答 */
    }
  }

  function resetGame(seed: number) {
    const next = buildToneBakeRun(seed, lv, readFocusTag());
    roundsRef.current = next;
    setRounds(next);
    idxRef.current = 0;
    burnsRef.current = cfg.burns;
    perfectRef.current = true;
    setIdx(0);
    setBurns(cfg.burns);
    setFeedback(null);
    setShake(null);
    setPop(null);
    setTip('先点 🔊 听一听，再判断这是第几声。');
    goPhase('bake');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('tone-detective') ?? timeSeed();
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

  function advance() {
    setFeedback(null);
    perfectRef.current = true;
    idxRef.current += 1;
    setIdx(idxRef.current);
    setShake(null);
    setTip('新一炉面团来啦，先点 🔊 听一听。');
  }

  function pick(tone: number) {
    if (phaseRef.current !== 'bake' || feedback) return;
    const current = roundsRef.current[idxRef.current];
    if (!current) return;
    recordGameAction(['oven', tone]);
    const ok = tone === current.word.tone;
    if (ok) {
      const gained = run.answer(true, toneTag(current.word));
      sfxCorrect();
      bump('+' + gained);
      setFeedback({ ok: true, tone });
      setTip(
        '出炉！' +
          current.word.marked +
          '（' +
          current.word.han +
          '）就是第' +
          current.word.tone +
          '声。'
      );
      if (perfectRef.current) {
        run.bonus(TONE_PERFECT_BONUS);
        bump('+' + gained + ' +' + TONE_PERFECT_BONUS);
        setTip(
          '一次就放对！+' +
            TONE_PERFECT_BONUS +
            '，出炉——' +
            current.word.marked +
            '（' +
            current.word.han +
            '）是第' +
            current.word.tone +
            '声。'
        );
      }
      const last = idxRef.current + 1 >= roundsRef.current.length;
      later(() => {
        if (last) {
          goPhase('won');
          sfxStar();
          later(() => {
            run.bonus(burnsRef.current * TONE_WIN_BURN_BONUS);
            finishRun();
          }, 700);
        } else {
          advance();
        }
      }, 760);
      return;
    }
    run.answer(false, toneTag(current.word));
    sfxWrong();
    vibrate();
    perfectRef.current = false;
    burnsRef.current = Math.max(0, burnsRef.current - 1);
    setBurns(burnsRef.current);
    setShake(tone);
    setFeedback({ ok: false, tone });
    later(() => setShake(null), 460);
    const answerLine =
      '烤糊一次。这个字是 ' +
      current.word.marked +
      '（' +
      current.word.han +
      '），第' +
      current.word.tone +
      '声。';
    setTip('放错炉子了，' + answerLine);
    if (burnsRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 1000);
      return;
    }
    later(() => {
      setFeedback(null);
      setTip('再听一遍 ' + current.word.syl + '，慢慢判断。');
    }, 1200);
  }

  /** 麦克风测出的音高形状：够像就替孩子预判一个炉子，孩子仍可自己改 */
  function handlePitch(res: PitchResult | null) {
    if (phaseRef.current !== 'bake' || feedback) return;
    if (!res) {
      setTip('麦克风没听见，用耳朵判断，或者再念一遍～');
      return;
    }
    if (res.similarity < MATCH_THRESHOLD) {
      setTip('曲线抓得不太清，再念一遍，把声音拖长一点～');
      return;
    }
    const pct = Math.round(res.similarity * 100);
    setTip(
      '麦克风听到你的音高' + SHAPE_TEXT[res.tone] + '，很像第 ' + res.tone + ' 声（' + pct + '%）。'
    );
    later(() => pick(res.tone), 900);
  }

  const customer = CUSTOMERS[idx % CUSTOMERS.length];

  return (
    <div
      data-testid="tone-detective"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#241708] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#7d4416_0%,#4d2a0e_50%,#241708_100%)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="burn-count"
              data-count={burns}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.burns }, (_, i) => (
                <span key={i} className={i < burns ? '' : 'opacity-25 grayscale'}>
                  🔥
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {burns}/{cfg.burns}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="bread-count" data-count={idx} className="tabular-nums">
              {Math.min(idx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="bake-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100"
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

        <div
          data-testid="order"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#fff4dc] px-3 py-2 text-[#4a2a12] shadow-[0_4px_0_rgba(0,0,0,0.25)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            {customer}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#a2622a]">
              order
            </p>
            <p className="text-[12.5px] font-bold leading-snug">{round.orderLine}</p>
          </div>
          <button
            type="button"
            data-testid="hear-btn"
            onClick={() => {
              sfxClick();
              speakWord();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f6c56b] text-lg shadow-[0_3px_0_#b07a34] transition hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a2622a]"
            aria-label="再听一遍这个字"
          >
            🔊
          </button>
        </div>

        <div className="mb-2">
          <PitchMeter
            key={idx}
            disabled={feedback !== null || phase !== 'bake'}
            onResult={handlePitch}
          />
        </div>

        <div data-testid="oven-grid" className="grid grid-cols-2 gap-1.5">
          {TONES.map((meta) => {
            const wrong = feedback !== null && !feedback.ok && feedback.tone === meta.t;
            const right = feedback !== null && feedback.ok && feedback.tone === meta.t;
            return (
              <button
                key={meta.t}
                type="button"
                data-testid={'oven-' + meta.t}
                data-tone={meta.t}
                disabled={feedback !== null || phase !== 'bake'}
                onClick={() => pick(meta.t)}
                className={
                  'rounded-2xl px-2 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ' +
                  (right
                    ? 'bg-emerald-600/90 text-white shadow-[0_3px_0_#065f46]'
                    : wrong
                      ? 'bg-red-600/80 text-white shadow-[0_3px_0_#7f1d1d]'
                      : 'bg-black/35 text-amber-100 ring-1 ring-white/10 hover:-translate-y-0.5 active:translate-y-0.5') +
                  (shake === meta.t
                    ? ' animate-[mokoShake_0.4s_ease-in-out] ring-2 ring-red-400'
                    : '')
                }
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-2xl font-black leading-none">{meta.mark}</span>
                  <svg aria-hidden viewBox="0 0 28 18" className="h-4 w-7">
                    <path
                      d={CONTOURS[meta.t]}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className={right ? 'text-white' : wrong ? 'text-white' : 'text-amber-300'}
                    />
                  </svg>
                </div>
                <div className="mt-0.5 text-[10px] font-black">{meta.label}</div>
                <div className="text-[10px] leading-tight text-amber-100/60">{meta.hint}</div>
              </button>
            );
          })}
        </div>

        <p
          data-testid="tone-tip"
          className="mt-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-amber-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'bake' ? null : (
        <div
          data-testid="tone-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e4] p-5 text-center text-[#4a2a12] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🎉' : '🔥'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '今天的炉子全出完了！' : '炉子糊味太重了'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#8a5a2d]">
              {phase === 'won'
                ? '烤了 ' + rounds.length + ' 个面包，还剩 ' + burns + ' 次机会。'
                : '烤糊 ' + cfg.burns + ' 次，先把「' + round.word.marked + '」记住。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#a2622a]">
              {phase === 'won'
                ? '剩余机会奖励 +' + burns * TONE_WIN_BURN_BONUS
                : '听一听声调曲线，再来一次。'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
