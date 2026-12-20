'use client';

import { useRef, useState } from 'react';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';

import { GaHud } from './GaHud';

// ---------------------------------------------------------------------------
// 识字配对 · 「翻牌记忆」（第二版：从四选一改成记忆翻牌）
//
// 第一版是「大字 + 四个词」的选择题：孩子只要认出字，点一下就结束，
// 既没有记忆负担，也没有「记住位置」的游戏感。这一版改成经典记忆翻牌：
//
//  1. 桌面扣着 2×N 张牌：一半是汉字，一半是对应的图画词（大象 / 太阳 …）；
//  2. 每次翻开两张，凑成一对（字 ↔ 它的图）就留在桌上，凑错就翻回去；
//  3. 翻错扣电（battery -1），翻对回电并加分；电量耗尽仍可继续到时间结束；
//  4. 全部配对成功 → 剩余秒数 ×2 作为奖励分；时间 60/75/90 秒（档位越高越短）。
//
// 规则纯函数：pairCountFor / buildDeck / isPair，种子随机（?seed= 可复现），
// 首帧渲染固定牌序（不打乱），挂载后才按种子洗牌，避免 hydration 不一致。
// ---------------------------------------------------------------------------

import {
  TIME,
  pairCountFor,
  Card,
  isPair,
  buildDeck,
  initialDeck,
  pairTag,
} from '@/lib/game-rules/character-match';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

export { PAIRS, buildDeck, isPair, pairCountFor } from '@/lib/game-rules/character-match';

export default function CharacterMatch({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const pairs = pairCountFor(lv);
  const seconds = TIME[lv];

  const run = useGaRun({
    gameId: 'character-match',
    maxBattery: pairs * 3,
    regen: 1,
    base: 10,
    bonusPerStreak: 4,
    onFinish,
  });
  const { time, resetTimer } = useCountdown(seconds, true, () => run.finish());

  const [deck, setDeck] = useState<Card[]>(() => initialDeck(lv));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number[]>([]);
  const lockRef = useRef(false);
  const matchedRef = useRef<number[]>([]);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 开局洗牌 + 重置所有局内状态；卸载时清掉延时器（翻牌动画的 setTimeout）。
  useMountEffect(() => {
    const seed =
      getGameSeed('character-match') ?? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    setDeck(buildDeck(makeRng(seed), lv));
    setFlipped([]);
    setMatched([]);
    setWrong([]);
    matchedRef.current = [];
    lockRef.current = false;
    resetTimer(seconds);
    run.reset();
    const timers = timersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.length = 0;
    };
  });

  function finishRun() {
    // 全部配对：剩余秒数折成奖励分（翻得快才是真本事）
    run.finish(time * 2);
  }

  function flip(card: Card) {
    if (lockRef.current || run.isFinished()) return;
    if (matched.includes(card.pairId)) return;
    if (flipped.includes(card.id)) return;
    recordGameAction(card.id);
    const next = [...flipped, card.id];
    setFlipped(next);
    if (next.length < 2) return;
    lockRef.current = true;
    const cards = next
      .map((id) => deck.find((c) => c.id === id))
      .filter((c): c is Card => Boolean(c));
    const [a, b] = cards;
    if (!a || !b) {
      lockRef.current = false;
      return;
    }
    if (isPair(a, b)) {
      run.answer(true, pairTag(a.kind));
      try {
        sfxCorrect();
        navigator.vibrate?.(20);
      } catch {}
      const nextMatched = [...matchedRef.current, a.pairId];
      matchedRef.current = nextMatched;
      timersRef.current.push(
        setTimeout(() => {
          setMatched(nextMatched);
          setFlipped([]);
          lockRef.current = false;
          if (nextMatched.length >= pairs) finishRun();
        }, 420)
      );
    } else {
      run.answer(false, pairTag(a.kind));
      try {
        sfxWrong();
        navigator.vibrate?.([35, 35, 35]);
      } catch {}
      setWrong([a.id, b.id]);
      timersRef.current.push(
        setTimeout(() => {
          setFlipped([]);
          setWrong([]);
          lockRef.current = false;
        }, 850)
      );
    }
  }

  const cols = deck.length <= 12 ? 4 : 4;

  return (
    <div className="rounded-[1.6rem] bg-gradient-to-b from-[#0f3d2e] via-[#14513c] to-[#0b2f24] p-4 text-white">
      <GaHud
        battery={run.battery}
        maxBattery={run.maxBattery}
        score={run.score}
        streak={run.streak}
        time={time}
        extra={'配对 ' + matched.length + '/' + pairs}
        tone="dark"
      />
      <p className="mb-3 text-center text-xs font-bold text-emerald-100/70">
        翻开两张：汉字 ↔ 它的图画。配错会翻回去，记位置哦。
      </p>
      <div
        className="grid gap-2 sm:gap-3"
        style={{ gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))' }}
      >
        {deck.map((card) => {
          const isMatched = matched.includes(card.pairId);
          const isOpen = flipped.includes(card.id) || isMatched || wrong.includes(card.id);
          const isWrong = wrong.includes(card.id);
          return (
            <button
              key={card.id}
              data-testid="card"
              data-open={isOpen ? '1' : '0'}
              onClick={() => flip(card)}
              aria-label={
                isOpen
                  ? card.kind === 'char'
                    ? '汉字 ' + card.char
                    : '图画 ' + card.word
                  : '扣着的牌'
              }
              className={
                'relative flex aspect-[3/4] items-center justify-center rounded-2xl border-2 p-1 transition-all duration-200 ' +
                (isMatched
                  ? 'border-emerald-300/70 bg-emerald-100/90 text-emerald-800 opacity-80'
                  : isWrong
                    ? 'animate-[mokoShake_0.4s_ease-in-out] border-rose-400 bg-rose-100 text-rose-700'
                    : isOpen
                      ? 'border-amber-300 bg-amber-50 text-[#3b1f63] shadow-lg'
                      : 'border-white/20 bg-gradient-to-br from-[#6d28d9] to-[#4c1d95] text-white/70 hover:-translate-y-1 hover:border-white/50')
              }
            >
              {isOpen ? (
                card.kind === 'char' ? (
                  <span className="text-3xl font-black sm:text-4xl">{card.char}</span>
                ) : (
                  <span className="flex flex-col items-center">
                    <span className="text-2xl leading-none sm:text-3xl">{card.emoji}</span>
                    <span className="mt-0.5 text-[10px] font-black sm:text-xs">{card.word}</span>
                  </span>
                )
              ) : (
                <span className="text-2xl font-black">?</span>
              )}
              {isMatched && <span className="absolute right-1 top-1 text-[10px]">✅</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        {matched.length >= pairs && (
          <span className="animate-bounce text-sm font-black text-amber-300">
            全部配对！剩余时间翻倍加分 🎉
          </span>
        )}
        {run.streak >= 2 && (
          <span className="rounded-full bg-orange-500/20 px-3 py-1 text-xs font-black text-orange-200">
            🔥 连对 {run.streak}
          </span>
        )}
      </div>
    </div>
  );
}
