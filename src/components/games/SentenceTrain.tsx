'use client';

/**
 * 句子小火车（sentence-train）
 *
 * 英语语序：车头 🚂 后面挂着一排空车厢，每节只能挂一个词。孩子看中文提示 + 图，
 * 从词卡架上按英语语序把词挂上去，挂满整列火车才发车。挂错了就废一张车票，
 * 这一列要重挂（已经挂对的保留，错的那张卡放回架上）。
 *
 * 服务端权威：开局领种子 → 每挂一个词 recordGameAction(['word', 下标]) →
 * 结束时服务端用同一种子重放 game-rules/sentence-builder 判分
 * （见 game-verify.verifySentenceTrain）。分数不由客户端上报。
 *
 * 刻意不用萌可元素：这是车站，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { speakEn } from '@/lib/speak';
import {
  TRAIN_BASE_SCORE,
  TRAIN_LEVELS,
  TRAIN_PERFECT_BONUS,
  TRAIN_STREAK_BONUS,
  TRAIN_WIN_TICKET_BONUS,
  buildTrainRun,
  normalizeTrainLevel,
  type TrainRound,
} from '@/lib/game-rules/sentence-builder';
import { focusRounds } from '@/lib/game-focus';
import { trainTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261220;

type Phase = 'ride' | 'won' | 'lost';

/** 站台上的装饰（固定值，保证首帧确定，不参与逻辑） */
const SIGNS = ['🏙️', '🌳', '🏫', '⛰️', '🏖️'];

export default function SentenceTrain({ onFinish, level }: Props) {
  const lv = normalizeTrainLevel(level);
  const cfg = TRAIN_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'sentence-train',
    maxBattery: cfg.tickets,
    regen: 0,
    base: TRAIN_BASE_SCORE,
    bonusPerStreak: TRAIN_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<TrainRound[]>(() =>
    focusRounds(buildTrainRun(PREVIEW_SEED, lv), trainTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [pos, setPos] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [tickets, setTickets] = useState(cfg.tickets);
  const [phase, setPhase] = useState<Phase>('ride');
  const [riding, setRiding] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('看中文提示，把词按英语语序挂上车厢。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('ride');
  const roundsRef = useRef<TrainRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const posRef = useRef(0);
  const usedRef = useRef<number[]>([]);
  const ticketsRef = useRef(cfg.tickets);
  const ridingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const words = round.sentence.en;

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

  function hear() {
    try {
      speakEn(words.join(' '), 0.7);
    } catch {
      /* 没有语音环境就只看提示，不影响作答 */
    }
  }

  function resetGame(seed: number) {
    const next = focusRounds(buildTrainRun(seed, lv), trainTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    posRef.current = 0;
    usedRef.current = [];
    ticketsRef.current = cfg.tickets;
    ridingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setPos(0);
    setUsed([]);
    setTickets(cfg.tickets);
    setRiding(false);
    setShake(null);
    setPop(null);
    setTip('看中文提示，把词按英语语序挂上车厢。');
    goPhase('ride');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('sentence-train') ?? timeSeed();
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

  /** 一列挂满：发车动画 → 下一列 / 结算 */
  function depart() {
    ridingRef.current = true;
    setRiding(true);
    sfxStar();
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    later(() => {
      ridingRef.current = false;
      setRiding(false);
      if (last) {
        const left = ticketsRef.current * TRAIN_WIN_TICKET_BONUS;
        if (left > 0) {
          run.bonus(left);
          bump('+' + left + ' 准点');
        }
        goPhase('won');
        later(finishRun, 800);
        return;
      }
      roundIdxRef.current += 1;
      posRef.current = 0;
      usedRef.current = [];
      perfectRef.current = true;
      setRoundIdx(roundIdxRef.current);
      setPos(0);
      setUsed([]);
      setTip('下一趟车来了，接着挂。');
    }, 800);
  }

  function place(idx: number) {
    if (phaseRef.current !== 'ride' || ridingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (usedRef.current.includes(idx)) return;
    const word = current.rack[idx];
    if (word === undefined) return;
    const want = current.sentence.en[posRef.current];
    recordGameAction(['word', idx]);
    if (word !== want) {
      run.answer(false, trainTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      ticketsRef.current = Math.max(0, ticketsRef.current - 1);
      setTickets(ticketsRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip('「' + word + '」挂错车厢了，废掉一张车票。这张卡放回架上，这一列重挂。');
      if (ticketsRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, trainTag(round));
    sfxCorrect();
    bump('+' + gained);
    const nextPos = posRef.current + 1;
    posRef.current = nextPos;
    usedRef.current = usedRef.current.concat([idx]);
    setPos(nextPos);
    setUsed(usedRef.current);
    if (nextPos < current.sentence.en.length) {
      setTip('接着挂下一节车厢。');
      return;
    }
    try {
      speakEn(current.sentence.en.join(' '), 0.75);
    } catch {
      /* 忽略 */
    }
    if (perfectRef.current) {
      run.bonus(TRAIN_PERFECT_BONUS);
      bump('+' + TRAIN_PERFECT_BONUS + ' 完美');
      setTip('一个词都没挂错！整列发车 🚂');
    } else {
      setTip('挂满了，发车 🚂');
    }
    depart();
  }

  const sign = SIGNS[roundIdx % SIGNS.length];
  const over = phase !== 'ride';
  const cars = words.map((w, i) => ({ i, filled: i < pos, word: w }));

  return (
    <div
      data-testid="sentence-train"
      className="relative mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-[#0b1626] text-white shadow-2xl ring-1 ring-white/10"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_-10%,#1d3f66_0%,#0b1626_65%)]" />

      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div data-testid="ga-hud" className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-sky-300/15 px-2 py-0.5 text-[10px] font-black text-sky-100 ring-1 ring-sky-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="ticket-count"
              data-count={tickets}
              className="flex items-center gap-0.5 text-[11px] font-black text-sky-100/90"
            >
              {Array.from({ length: cfg.tickets }, (_, i) => (
                <span key={i} className={i < tickets ? '' : 'opacity-25 grayscale'}>
                  🎫
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {tickets}/{cfg.tickets}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-sky-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="sentence-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="train-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-300/15 px-2.5 py-1 text-sm font-black text-sky-100"
            >
              <span aria-hidden>🪙</span>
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
          data-testid="hint"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-white/95 px-3 py-2 text-[#10233a] shadow-[0_4px_0_rgba(0,0,0,0.25)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            {round.sentence.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black">{round.sentence.zh}</p>
            <p className="truncate text-[11px] text-[#4a5a6a]">
              {sign} 第 {roundIdx + 1} 站 · 这一列要说这句话
            </p>
          </div>
          <button
            type="button"
            data-testid="hear-btn"
            onClick={() => {
              sfxClick();
              hear();
            }}
            className="shrink-0 rounded-full bg-[#10233a] px-3 py-1.5 text-xs font-black text-white active:translate-y-[1px]"
          >
            🔊 听一听
          </button>
        </div>

        <div className="mb-2 rounded-2xl bg-[#132a45] p-2 ring-1 ring-white/10">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-sky-100/70">
            <span>
              车厢 {pos}/{words.length}
            </span>
            <span>{riding ? '🚂 发车！' : '挂满就发车'}</span>
          </div>
          <div
            data-testid="cars"
            className={`flex flex-wrap items-stretch gap-1 transition-transform duration-500 ${
              riding ? 'translate-x-2' : ''
            }`}
          >
            <span aria-hidden className="flex w-9 items-center justify-center text-2xl">
              🚂
            </span>
            {cars.map((c) => (
              <span
                key={c.i}
                data-testid={'car-' + c.i}
                data-filled={c.filled ? '1' : '0'}
                className={
                  'flex min-w-[3rem] items-center justify-center rounded-md px-2 py-1.5 text-xs font-black ' +
                  (c.filled
                    ? 'bg-gradient-to-b from-sky-200 to-sky-400 text-[#10233a] shadow-[0_2px_0_#4b7fa8]'
                    : 'border border-dashed border-white/25 bg-white/5 text-white/30')
                }
              >
                {c.filled ? c.word : '？'}
              </span>
            ))}
          </div>
          <div aria-hidden className="mt-1 h-1 rounded-full bg-white/10" />
        </div>

        <div data-testid="rack" className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
          {round.rack.map((w, i) => {
            const gone = used.includes(i);
            return (
              <button
                key={i}
                type="button"
                data-testid={'tile-' + i}
                data-word={w}
                disabled={gone || over}
                onClick={() => place(i)}
                className={
                  'rounded-xl px-1 py-2 text-sm font-black transition ' +
                  (gone
                    ? 'bg-white/5 text-white/20'
                    : 'bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2a10] shadow-[0_3px_0_#8a6a2d] active:translate-y-[2px] active:shadow-none') +
                  (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
                }
              >
                {w}
              </button>
            );
          })}
        </div>

        <p data-testid="train-tip" className="mt-2 text-center text-[11px] text-sky-100/70">
          {tip}
        </p>

        {over ? (
          <div
            data-testid="train-result"
            className="mt-2 rounded-2xl bg-white/95 px-3 py-3 text-center text-[#10233a]"
          >
            <p className="text-base font-black">
              {phase === 'won' ? '🚂 全部列车都到站了！' : '🎫 车票用完了，今天先到这儿'}
            </p>
            <p className="mt-1 text-xs text-[#4a5a6a]">
              本局得分 <span className="font-black">{run.score}</span> 分 · 送完 {roundIdx}/
              {rounds.length} 列
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
