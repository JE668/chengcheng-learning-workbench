'use client';

/**
 * 听音取词牌（word-match）
 *
 * 书铺里的词牌架：架子上摊着一排中文字牌，孩子听一句英文，
 * 把意思对的那块牌挂到订单夹上。挂错一块就掉一次牌（机会 -1），同一个词可以再挂。
 *
 * 服务端权威：开局领种子 → 每挂一块牌 recordGameAction(['card', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/word-match 判分（见 verifyWordMatch）。
 * 刻意不使用萌可元素：这是街角书铺，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import { speakEn } from '@/lib/speak';
import {
  MATCH_BASE_SCORE,
  MATCH_LEVELS,
  MATCH_PERFECT_BONUS,
  MATCH_STREAK_BONUS,
  MATCH_WIN_MISS_BONUS,
  buildMatchRun,
  normalizeMatchLevel,
  type MatchRound,
} from '@/lib/game-rules/word-match';
import { focusRounds } from '@/lib/game-focus';
import { matchTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

/** 首帧占位种子：SSR 与客户端首帧必须一致，挂载后再换成真种子 */
const PREVIEW_SEED = 20261221;

type Phase = 'match' | 'won' | 'lost';

/** 来下单的客人（固定顺序轮换，保证首帧确定） */
const CUSTOMERS = ['🧑‍🦱', '👩‍🏫', '👦', '🧓', '🐱'];

export default function WordMatch({ onFinish, level }: Props) {
  const lv = normalizeMatchLevel(level);
  const cfg = MATCH_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'word-match',
    maxBattery: cfg.misses,
    regen: 0,
    base: MATCH_BASE_SCORE,
    bonusPerStreak: MATCH_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<MatchRound[]>(() =>
    focusRounds(buildMatchRun(PREVIEW_SEED, lv), matchTag)
  );
  const [idx, setIdx] = useState(0);
  const [misses, setMisses] = useState(cfg.misses);
  const [phase, setPhase] = useState<Phase>('match');
  const [picked, setPicked] = useState<{ ok: boolean; card: number } | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState('先点 🔊 听一听这句英文，再取下意思对的词牌。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('match');
  const roundsRef = useRef<MatchRound[]>(rounds);
  const idxRef = useRef(0);
  const missesRef = useRef(cfg.misses);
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
    const w = roundsRef.current[idxRef.current]?.entry;
    if (!w) return;
    try {
      speakEn(w.en, 0.7);
    } catch {
      /* 没有语音环境就只看图与词表，不影响作答 */
    }
  }

  function resetGame(seed: number) {
    const next = focusRounds(buildMatchRun(seed, lv), matchTag);
    roundsRef.current = next;
    setRounds(next);
    idxRef.current = 0;
    missesRef.current = cfg.misses;
    perfectRef.current = true;
    setIdx(0);
    setMisses(cfg.misses);
    setPicked(null);
    setShake(null);
    setPop(null);
    setTip('先点 🔊 听一听这句英文，再取下意思对的词牌。');
    goPhase('match');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('word-match') ?? timeSeed();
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

  function take(card: number) {
    if (phaseRef.current !== 'match' || picked) return;
    const current = roundsRef.current[idxRef.current];
    if (!current) return;
    if (card < 0 || card >= current.cards.length) return;
    recordGameAction(['card', card]);
    const ok = card === current.answer;
    if (ok) {
      const gained = run.answer(true, matchTag(round));
      sfxCorrect();
      bump('+' + gained);
      setPicked({ ok: true, card });
      if (perfectRef.current) {
        run.bonus(MATCH_PERFECT_BONUS);
        bump('+' + gained + ' +' + MATCH_PERFECT_BONUS);
        setTip(
          '一挂就对！+' +
            MATCH_PERFECT_BONUS +
            '——' +
            current.entry.en +
            ' 就是「' +
            current.entry.zh +
            '」。'
        );
      } else {
        setTip('挂对了！' + current.entry.en + ' 就是「' + current.entry.zh + '」。');
      }
      const last = idxRef.current + 1 >= roundsRef.current.length;
      later(() => {
        if (last) {
          goPhase('won');
          sfxStar();
          later(() => {
            run.bonus(missesRef.current * MATCH_WIN_MISS_BONUS);
            finishRun();
          }, 700);
        } else {
          setPicked(null);
          perfectRef.current = true;
          idxRef.current += 1;
          setIdx(idxRef.current);
          setShake(null);
          setTip('下一位客人来啦，先点 🔊 听一听。');
        }
      }, 760);
      return;
    }
    run.answer(false, matchTag(round));
    sfxWrong();
    vibrate();
    perfectRef.current = false;
    missesRef.current = Math.max(0, missesRef.current - 1);
    setMisses(missesRef.current);
    setShake(card);
    setPicked({ ok: false, card });
    later(() => setShake(null), 460);
    setTip(
      '这块牌掉了——「' +
        current.cards[card].zh +
        '」不是 ' +
        current.entry.en +
        ' 的意思，再听一遍。'
    );
    if (missesRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 1000);
      return;
    }
    later(() => {
      setPicked(null);
      setTip('再点 🔊 听一遍，慢慢挑。');
    }, 1200);
  }

  const customer = CUSTOMERS[idx % CUSTOMERS.length];
  const hung = picked && picked.ok ? round.cards[picked.card] : null;

  return (
    <div
      data-testid="word-match"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#101d18] text-emerald-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#1f4438_0%,#14312a_50%,#101d18_100%)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-300/15 px-2 py-0.5 text-[10px] font-black text-emerald-100 ring-1 ring-emerald-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="miss-count"
              data-count={misses}
              className="flex items-center gap-0.5 text-[11px] font-black text-emerald-100/90"
            >
              {Array.from({ length: cfg.misses }, (_, i) => (
                <span key={i} className={i < misses ? '' : 'opacity-25 grayscale'}>
                  🎴
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {misses}/{cfg.misses}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="card-count" data-count={idx} className="tabular-nums">
              {Math.min(idx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="match-score"
              className="relative flex items-center gap-1 rounded-full bg-emerald-300/15 px-2.5 py-1 text-sm font-black text-emerald-100"
            >
              <span aria-hidden>🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-emerald-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="order"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#fdf7e8] px-3 py-2 text-[#2f2412] shadow-[0_4px_0_rgba(0,0,0,0.25)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            {customer}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#7a6a3a]">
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
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8c98a] text-lg shadow-[0_3px_0_#a8843f] transition hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a6a3a]"
            aria-label="再听一遍这句英文"
          >
            🔊
          </button>
        </div>

        <div
          data-testid="hang"
          className="mb-2 flex items-center gap-2 rounded-2xl border-2 border-dashed border-emerald-200/25 bg-black/25 px-3 py-2"
        >
          <span aria-hidden className="text-lg">
            📎
          </span>
          <span className="text-[11px] font-bold text-emerald-100/60">订单夹</span>
          {hung ? (
            <span className="rounded-lg bg-[#fdf7e8] px-3 py-1 text-lg font-black text-[#2f2412] shadow-[0_2px_0_#a8843f] animate-[popIn_0.2s_ease-out_both]">
              {hung.zh}
            </span>
          ) : (
            <span className="text-[11px] font-bold text-emerald-100/40">
              还空着，取一块牌挂上来
            </span>
          )}
          <span className="ml-auto text-[10px] font-bold tabular-nums text-emerald-100/50">
            {round.entry.emoji}
          </span>
        </div>

        <div
          data-testid="rack"
          className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/25 p-2 ring-1 ring-white/10 sm:grid-cols-3"
        >
          {round.cards.map((card, i) => {
            const wrong = picked !== null && !picked.ok && picked.card === i;
            const right = picked !== null && picked.ok && picked.card === i;
            return (
              <button
                key={card.id}
                type="button"
                data-testid={'card-' + i}
                data-zh={card.zh}
                disabled={picked !== null || phase !== 'match'}
                onClick={() => take(i)}
                className={
                  'rounded-xl px-2 py-3 text-lg font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 ' +
                  (right
                    ? 'bg-emerald-600 text-white shadow-[0_3px_0_#065f46]'
                    : wrong
                      ? 'bg-red-600/80 text-white shadow-[0_3px_0_#7f1d1d]'
                      : 'bg-gradient-to-b from-[#fdf7e8] to-[#e6d6ae] text-[#2f2412] shadow-[0_3px_0_#a8843f] hover:-translate-y-0.5 active:translate-y-0.5') +
                  (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out] ring-2 ring-red-400' : '')
                }
              >
                {card.zh}
              </button>
            );
          })}
        </div>

        <p
          data-testid="match-tip"
          className="mt-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-emerald-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'match' ? null : (
        <div
          data-testid="match-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fdf7e8] p-5 text-center text-[#2f2412] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '🎉' : '🎴'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '词牌全都挂上了！' : '掉牌掉得太多啦'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#6b5a2a]">
              {phase === 'won'
                ? '挂了 ' + rounds.length + ' 个词，还剩 ' + misses + ' 次机会。'
                : '掉了 ' +
                  cfg.misses +
                  ' 次牌，先把「' +
                  round.entry.en +
                  ' = ' +
                  round.entry.zh +
                  '」记住。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#7a6a3a]">
              {phase === 'won'
                ? '剩余机会奖励 +' + misses * MATCH_WIN_MISS_BONUS
                : '先听英文，再想它的意思，最后挑牌。'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
