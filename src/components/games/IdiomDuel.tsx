'use client';

/**
 * 成语对牌（idiom-duel）
 *
 * 深夜茶楼里跟对手打牌：对手先甩出一句缺了一个字的成语，孩子从手里挑出能补全的那张压上去。
 * 压对了这一局就赢，压错了折一支笔墨；笔墨用完这局牌就打不下去。
 * 对手（萌可）不是摆设：它每局压不压得对由种子决定，答对够 3 次就顺走一支笔墨，
 * 所以手要稳、心要静 —— 抢分的对手才会让人紧张。
 *
 * 服务端权威：开局领种子 → 每次出牌 recordGameAction(['card', 牌下标]) →
 * 结束时服务端按同一种子重放 game-rules/idiom-duel 判分（见 game-verify.verifyIdiomDuel）。
 * 刻意不使用萌可元素：这是街角茶楼的牌桌，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  IDIOM_BASE_SCORE,
  IDIOM_LEVELS,
  IDIOM_PERFECT_BONUS,
  IDIOM_STREAK_BONUS,
  IDIOM_WIN_QUILL_BONUS,
  RIVAL_BASE_SCORE,
  RIVAL_STEAL_EVERY,
  buildIdiomRun,
  normalizeIdiomLevel,
  rivalOk,
  rivalPlan,
  type IdiomRound,
  idiomTag,
} from '@/lib/game-rules/idiom-duel';
import { focusRounds } from '@/lib/game-focus';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261230;

const OPPONENTS = ['🐯', '🦊', '🐼', '🦉', '🐸'];

type Phase = 'play' | 'won' | 'lost';

const OPENING = '看清对手的成语缺哪个字，挑一张牌压上去。';

export default function IdiomDuel({ onFinish, level }: Props) {
  const lv = normalizeIdiomLevel(level);
  const cfg = IDIOM_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'idiom-duel',
    maxBattery: cfg.quills,
    regen: 0,
    base: IDIOM_BASE_SCORE,
    bonusPerStreak: IDIOM_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<IdiomRound[]>(() =>
    focusRounds(buildIdiomRun(PREVIEW_SEED, lv), idiomTag)
  );
  const [idx, setIdx] = useState(0);
  const [quills, setQuills] = useState(cfg.quills);
  const [phase, setPhase] = useState<Phase>('play');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(OPENING);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);
  const [rivalOkN, setRivalOkN] = useState(0);

  const phaseRef = useRef<Phase>('play');
  const idxRef = useRef(0);
  const quillsRef = useRef(cfg.quills);
  const roundsRef = useRef<IdiomRound[]>(rounds);
  const cleanRef = useRef(true);
  const busyRef = useRef(false);
  const popKeyRef = useRef(0);
  const shakeKeyRef = useRef(0);
  const planRef = useRef<boolean[]>([]);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const opponent = OPPONENTS[idx % OPPONENTS.length];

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
    const next = focusRounds(buildIdiomRun(seed, lv), idiomTag);
    roundsRef.current = next;
    idxRef.current = 0;
    quillsRef.current = cfg.quills;
    cleanRef.current = true;
    planRef.current = rivalPlan(seed, lv);
    setRivalOkN(0);
    busyRef.current = false;
    setBusy(false);
    setRounds(next);
    setIdx(0);
    setQuills(cfg.quills);
    setPicked(null);
    setShake(null);
    setPop(null);
    setTip(OPENING);
    goPhase('play');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('idiom-duel') ?? timeSeed();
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

  function nextRound() {
    busyRef.current = false;
    setBusy(false);
    setPicked(null);
    const next = idxRef.current + 1;
    idxRef.current = next;
    setIdx(next);
    if (next >= roundsRef.current.length) {
      run.bonus(quillsRef.current * IDIOM_WIN_QUILL_BONUS);
      goPhase('won');
      sfxStar();
      setTip('这一桌牌全压中了！');
      later(finishRun, 700);
      return;
    }
    setTip(OPENING);
  }

  function play(i: number) {
    if (phaseRef.current !== 'play' || busyRef.current) return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    const ok = i === r.answer;
    recordGameAction(['card', i]);
    sfxClick();
    if (ok) {
      busyRef.current = true;
      setBusy(true);
      const gained = run.answer(true, idiomTag(r));
      const perfect = cleanRef.current ? IDIOM_PERFECT_BONUS : 0;
      if (perfect > 0) run.bonus(perfect);
      setPicked(i);
      sfxCorrect();
      bump('+' + (gained + perfect));
      let tipText = '压对了！这张「' + r.cards[i] + '」正合适。';
      // 萌可也打这一局：它的输赢早就由种子定下了，答对够 3 次就顺走一支笔墨。
      const rivalNow = rivalOk(planRef.current, idxRef.current + 1);
      if (rivalNow > rivalOkN) {
        setRivalOkN(rivalNow);
        const left = quillsRef.current - (rivalNow % RIVAL_STEAL_EVERY === 0 ? 1 : 0);
        if (rivalNow % RIVAL_STEAL_EVERY === 0) {
          quillsRef.current = left;
          setQuills(left);
          shakeKeyRef.current += 1;
          setShake(shakeKeyRef.current);
          later(() => setShake(null), 460);
          if (left <= 0) {
            setTip('萌可把笔墨全抢走了……这桌牌打不下去了。');
            goPhase('lost');
            later(finishRun, 900);
            return;
          }
          tipText =
            '萌可也压对了这一局，还顺走你一支笔墨（剩 ' +
            left +
            ' 支）。它 ' +
            rivalNow * RIVAL_BASE_SCORE +
            ' 分。';
        } else {
          tipText = '萌可也压对了这一局（它 ' + rivalNow * RIVAL_BASE_SCORE + ' 分），盯紧它。';
        }
      }
      setTip(tipText);
      later(nextRound, 760);
      return;
    }
    run.answer(false, idiomTag(r));
    cleanRef.current = false;
    sfxWrong();
    vibrate();
    const left = quillsRef.current - 1;
    quillsRef.current = left;
    setQuills(left);
    shakeKeyRef.current += 1;
    setShake(shakeKeyRef.current);
    later(() => setShake(null), 460);
    if (left <= 0) {
      setTip('笔墨全折断了……这桌牌打不下去了。');
      goPhase('lost');
      later(finishRun, 900);
      return;
    }
    setTip('这张压不上……再看看缺的是哪个字，还剩 ' + left + ' 支笔墨。');
  }

  const done = phase !== 'play';
  return (
    <div
      data-testid="idiom-duel"
      className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-3xl bg-[#1a0e16] p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-white sm:p-3 md:pb-3"
      style={{
        background: 'radial-gradient(120% 100% at 50% 0%, #3a1f2e, #26141f 55%, #140a11)',
      }}
    >
      <div
        data-testid="ga-hud"
        className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-white/5 px-3 py-2 text-sm"
      >
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🖌️</span>
          <span data-testid="quill-count" data-count={quills} className="font-bold">
            {quills}
          </span>
          <span className="text-white/60">/{cfg.quills}</span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🔥</span>
          <span data-testid="streak" className="font-bold">
            {run.streak}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🀄</span>
          <span data-testid="duel-count" data-count={idx} className="font-bold">
            {idx}/{rounds.length}
          </span>
        </span>
        <span data-testid="duel-score" className="font-bold text-emerald-300">
          {run.score}
        </span>
      </div>

      <div className="mb-2 flex items-start gap-2 rounded-2xl bg-[#fdf3dd] px-3 py-2 text-[#2a1c10]">
        <span aria-hidden="true" className="text-2xl leading-none">
          {opponent}
        </span>
        <div data-testid="order" className="text-sm font-semibold leading-snug sm:text-base">
          {round.orderLine}
        </div>
      </div>

      <div
        data-testid="rival-bar"
        className="mb-2 flex items-center gap-1.5 rounded-2xl bg-white/5 px-3 py-1.5 text-[11px] text-white/70 sm:text-xs"
      >
        <span aria-hidden="true">{opponent}</span>
        <span>萌可</span>
        <span
          data-testid="rival-score"
          data-score={rivalOkN * RIVAL_BASE_SCORE}
          className="font-bold text-amber-200"
        >
          {rivalOkN * RIVAL_BASE_SCORE}
        </span>
        <span className="text-white/40">分</span>
        <span className="ml-auto text-white/60">
          {'再压对 ' + (RIVAL_STEAL_EVERY - (rivalOkN % RIVAL_STEAL_EVERY)) + ' 局就顺走一支笔墨'}
        </span>
      </div>

      <div
        data-testid="prompt"
        className="mb-2 flex items-center justify-center gap-1.5 rounded-2xl bg-[#241019] px-3 py-4 sm:gap-2"
      >
        {round.prompt.split(' ').map((c, i) =>
          c === '○' ? (
            <span
              key={i}
              className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-amber-300/70 text-2xl font-black text-amber-300 sm:h-16 sm:w-16 sm:text-3xl"
            >
              ?
            </span>
          ) : (
            <span
              key={i}
              className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10 text-2xl font-black sm:h-16 sm:w-16 sm:text-3xl"
            >
              {c}
            </span>
          )
        )}
      </div>
      <div
        data-testid="table"
        className="flex flex-wrap items-center justify-center gap-2 sm:gap-3"
      >
        {round.cards.map((c, i) => (
          <button
            key={i}
            type="button"
            data-testid={'card-' + i}
            data-char={c}
            disabled={done || busy}
            onClick={() => play(i)}
            className={
              'flex h-20 w-16 flex-col items-center justify-center rounded-2xl text-2xl font-black transition active:translate-y-[2px] disabled:opacity-60 sm:h-24 sm:w-20 sm:text-3xl ' +
              (picked === i
                ? 'bg-gradient-to-b from-emerald-300 to-emerald-500 text-[#0d2a1c] shadow-[0_4px_0_#14603f]'
                : 'bg-gradient-to-b from-[#fdf3dd] to-[#e2cfa6] text-[#2a1c10] shadow-[0_4px_0_#8a7350]')
            }
          >
            <span className="text-[10px] font-normal opacity-60">压</span>
            {c}
          </button>
        ))}
      </div>

      <div
        data-testid="duel-tip"
        className={
          'mt-2 rounded-2xl bg-white/5 px-3 py-2 text-xs leading-snug text-white/80 sm:text-sm ' +
          (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
        }
      >
        {tip}
      </div>

      {pop ? (
        <span
          key={pop.key}
          className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 animate-[celebratePop_0.9s_ease-out_forwards] text-2xl font-black text-amber-300"
        >
          {pop.text}
        </span>
      ) : null}

      {done ? (
        <div
          data-testid="duel-result"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 px-6 text-center backdrop-blur-sm"
        >
          <div className="text-5xl">{phase === 'won' ? '🏆' : '🖌️'}</div>
          <div className="text-xl font-black">
            {phase === 'won' ? '这一桌牌全压中了！' : '笔墨用完了'}
          </div>
          <div className="text-sm text-white/80">本局得分 {run.score}</div>
          <div data-testid="duel-versus" className="text-sm font-bold text-amber-200">
            你 {run.score} : 萌可 {rivalOkN * RIVAL_BASE_SCORE}
          </div>
          {rivalOkN > 0 ? (
            <div data-testid="duel-rival-note" className="text-xs text-white/70">
              萌可压对了 {rivalOkN} 局，顺走你 {Math.floor(rivalOkN / RIVAL_STEAL_EVERY)} 支笔墨
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
