'use client';

/**
 * 错别字侦探（typo-detective）
 *
 * 一份作业里藏着一个错别字：先点出写错的那个字（圈证），再从四块候选字牌里
 * 挑出正确的写法（结案）。圈错或挑错就少一次放大镜，机会用完案子就断了。
 *
 * 服务端权威：开局领种子 → 每点一下 recordGameAction(['spot', i] / ['fix', i]) →
 * 结束时服务端按同一种子重放 game-rules/typo-detective 判分（见 game-verify.verifyTypoDetective）。
 * 刻意不使用萌可元素：这是孩子自己开的侦探社。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  TYPO_BASE_SCORE,
  TYPO_LEVELS,
  TYPO_PERFECT_BONUS,
  TYPO_STREAK_BONUS,
  TYPO_WIN_MAG_BONUS,
  buildTypoRun,
  normalizeTypoLevel,
} from '@/lib/game-rules/typo-detective';
import { focusRounds } from '@/lib/game-focus';
import { typoTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261223;

type Phase = 'play' | 'won' | 'lost';

/** 桌面上的固定摆件（保证首帧确定） */
const DESK = ['🕯️', '📎', '☕', '🖋️'];

export default function TypoDetective({ onFinish, level }: Props) {
  const lv = normalizeTypoLevel(level);
  const cfg = TYPO_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'typo-detective',
    maxBattery: cfg.magnifiers,
    regen: 1,
    base: TYPO_BASE_SCORE,
    bonusPerStreak: TYPO_STREAK_BONUS,
    onFinish,
  });

  const [seed, setSeed] = useState(PREVIEW_SEED);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('play');
  const [spotDone, setSpotDone] = useState(false);
  const [fixed, setFixed] = useState(false);
  const [magnifiers, setMagnifiers] = useState(cfg.magnifiers);
  const [tip, setTip] = useState('先读一遍这份作业，找到写错的字就点它。');
  const [shake, setShake] = useState<number | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const idxRef = useRef(0);
  const spotRef = useRef(false);
  const magnifiersRef = useRef(cfg.magnifiers);
  const missedRef = useRef(false);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const rounds = useMemo(() => focusRounds(buildTypoRun(seed, lv), typoTag), [seed, lv]);
  const roundsRef = useRef(rounds);
  // 渲染期不写 ref（react-hooks/refs）：换种子后由 effect 同步
  useEffect(() => {
    roundsRef.current = rounds;
  }, [rounds]);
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

  function shakeAt(pos: number) {
    setShake(pos);
    later(() => setShake(null), 460);
  }

  function spendMagnifier() {
    magnifiersRef.current -= 1;
    setMagnifiers(magnifiersRef.current);
    missedRef.current = true;
    if (magnifiersRef.current <= 0) {
      goPhase('lost');
      later(() => finishRun(), 800);
    }
  }

  function finishRun() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.finish();
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const real = getGameSeed('typo-detective') ?? timeSeed();
    setSeed(real);
    idxRef.current = 0;
    setIdx(0);
    spotRef.current = false;
    setSpotDone(false);
    setFixed(false);
    missedRef.current = false;
    magnifiersRef.current = cfg.magnifiers;
    setMagnifiers(cfg.magnifiers);
    setShake(null);
    setPop(null);
    setTip('先读一遍这份作业，找到写错的字就点它。');
    goPhase('play');
    run.reset();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  });

  function tapChar(pos: number) {
    if (phaseRef.current !== 'play' || spotRef.current) return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    recordGameAction(['spot', pos]);
    if (pos !== r.wrongIndex) {
      sfxWrong();
      vibrate();
      run.answer(false, typoTag(round));
      spendMagnifier();
      shakeAt(pos);
      setTip('这个字没写错，再仔细看看别的字。');
      return;
    }
    sfxCorrect();
    run.answer(true, typoTag(round));
    spotRef.current = true;
    setSpotDone(true);
    setTip('圈对啦！这个字写错了，从下面挑出正确的写法。');
  }

  function pickFix(pos: number) {
    if (phaseRef.current !== 'play' || !spotRef.current) return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    recordGameAction(['fix', pos]);
    if (pos !== r.answerIndex) {
      sfxWrong();
      vibrate();
      run.answer(false, typoTag(round));
      spendMagnifier();
      shakeAt(r.wrongIndex);
      setTip('还不是这个字，注意它的偏旁部首。');
      return;
    }
    sfxCorrect();
    run.answer(true, typoTag(round));
    if (!missedRef.current) {
      run.bonus(TYPO_PERFECT_BONUS);
      bump('+' + TYPO_PERFECT_BONUS + ' 完美结案');
    } else {
      bump('+结案');
    }
    setFixed(true);
    setTip(r.tip);
    const last = idxRef.current + 1 >= roundsRef.current.length;
    later(() => {
      if (last) {
        sfxStar();
        goPhase('won');
        later(() => {
          run.bonus(magnifiersRef.current * TYPO_WIN_MAG_BONUS);
          finishRun();
        }, 700);
        return;
      }
      idxRef.current += 1;
      setIdx(idxRef.current);
      spotRef.current = false;
      setSpotDone(false);
      setFixed(false);
      missedRef.current = false;
      setShake(null);
      setTip('继续找下一个错别字。');
    }, 1100);
  }

  function tap(pos: number) {
    if (fixed) {
      sfxClick();
      return;
    }
    tapChar(pos);
  }

  return (
    <div
      data-testid="typo-detective"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#2b1a10] text-[#f6e7c6]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#4a2c17_0%,#33200f_55%,#1d1209_100%)]"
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
              data-testid="magnifier-count"
              data-count={magnifiers}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.magnifiers }, (_, i) => (
                <span key={i} className={i < magnifiers ? '' : 'opacity-25 grayscale'}>
                  🔍
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {magnifiers}/{cfg.magnifiers}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="case-count" data-count={idx} className="tabular-nums">
              {Math.min(idx + 1, rounds.length)}/{rounds.length} 案
            </span>
            <span
              data-testid="typo-score"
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
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#f6e7c6] px-3 py-2 text-[#3b2412] shadow-[0_4px_0_rgba(0,0,0,0.3)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            🕵️
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#8a6a3a]">
              case file
            </p>
            <p className="text-[12.5px] font-bold leading-snug">{round.orderLine}</p>
          </div>
          <span aria-hidden className="flex shrink-0 items-center gap-0.5 text-sm opacity-70">
            {DESK.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </span>
        </div>

        <div
          data-testid="sentence"
          className="rounded-3xl bg-[#fbf3dd] px-2.5 py-3 text-[#3b2412] shadow-[0_4px_0_rgba(0,0,0,0.3)]"
        >
          <div className="flex flex-wrap items-center justify-center gap-1">
            {round.chars.map((ch, pos) => {
              const isWrong = pos === round.wrongIndex;
              const state = isWrong && fixed ? 'fixed' : isWrong && spotDone ? 'spotted' : 'plain';
              return (
                <button
                  key={pos}
                  type="button"
                  data-testid={'char-' + pos}
                  data-wrong={isWrong ? '1' : '0'}
                  data-state={state}
                  disabled={fixed || (spotDone && !isWrong)}
                  onClick={() => tap(pos)}
                  className={
                    'flex h-9 w-9 items-center justify-center rounded-lg text-xl font-black transition sm:h-10 sm:w-10 sm:text-2xl ' +
                    (state === 'fixed'
                      ? 'bg-emerald-200 text-emerald-900 ring-2 ring-emerald-400'
                      : state === 'spotted'
                        ? 'bg-rose-100 text-rose-900 ring-2 ring-rose-400'
                        : 'bg-white/70 text-[#3b2412] ring-1 ring-[#d9c39a] hover:-translate-y-0.5') +
                    (shake === pos ? ' animate-[mokoShake_0.4s_ease-in-out]' : '') +
                    ' disabled:opacity-100'
                  }
                >
                  {isWrong && fixed ? round.correct : ch}
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-testid="fix-panel"
          className="mt-2 rounded-2xl bg-black/30 p-2 ring-1 ring-white/10"
        >
          <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-100/60">
            正确的写法是
          </p>
          {spotDone ? (
            <div className="grid grid-cols-4 gap-1.5">
              {round.options.map((ch, pos) => (
                <button
                  key={pos}
                  type="button"
                  data-testid={'fix-' + pos}
                  data-char={ch}
                  disabled={fixed}
                  onClick={() => pickFix(pos)}
                  className="h-12 rounded-xl bg-gradient-to-b from-[#f8d79a] to-[#d99a45] text-xl font-black text-[#3b2412] shadow-[0_3px_0_#8a5a2d] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                >
                  {ch}
                </button>
              ))}
            </div>
          ) : (
            <p className="py-2 text-center text-[11px] font-bold text-amber-100/50">
              先在句子里圈出错字
            </p>
          )}
        </div>

        <p
          data-testid="typo-tip"
          className="mt-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-amber-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'play' ? null : (
        <div
          data-testid="typo-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fbf3dd] p-5 text-center text-[#3b2412] shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🔍' : '🕯️'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '真相大白！' : '放大镜用完了'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#8a6a3a]">
              {phase === 'won'
                ? '结掉 ' + rounds.length + ' 件案子，还剩 ' + magnifiers + ' 次放大镜。'
                : '线索断了，先把这几个容易写错的字记下来，下次再来。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#a2622a]">
              {phase === 'won'
                ? '剩余放大镜奖励 +' + magnifiers * TYPO_WIN_MAG_BONUS
                : '形近字要看偏旁：目字旁看东西，日字旁说天气。'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
