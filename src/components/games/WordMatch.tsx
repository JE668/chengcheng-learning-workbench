'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, COUNT, TIME, BATTERY, Card, makeDeck } from '@/lib/game-rules/word-match';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

export default function WordMatch({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const pairCount = COUNT[lv];
  // 首帧确定性：固定种子切词（SSR 与客户端首帧一致），挂载后再洗牌。
  const [initial] = useState(() => makeDeck(makeRng(pairCount * 977 + 3), pairCount));
  const rngRef = useRef<Rng>(makeRng(pairCount * 977 + 3));
  const [pairs, setPairs] = useState(initial.pairs);
  const [cards, setCards] = useState<Card[]>(initial.deck);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'word-match', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('word-match') ?? Date.now() >>> 0);
    const next = makeDeck(rngRef.current, pairCount);
    setPairs(next.pairs);
    setCards(next.deck);
  }, [pairCount]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  useUpdateEffect(() => {
    if (!done && cards.length && cards.every((c) => c.matched)) finish();
  }, [cards, done, finish]);

  function click(i: number) {
    if (done || cards[i].flipped || cards[i].matched || flipped.length >= 2) return;
    recordGameAction(i);
    // 不可变更新：新对象 + 函数式 setState（见 PinyinEliminate 的同类注释）
    setCards((prev) => prev.map((c, k) => (k === i ? { ...c, flipped: true } : c)));
    const nf = [...flipped, i];
    setFlipped(nf);
    if (nf.length !== 2) return;
    const [a, b] = nf;
    const match = pairs.some(
      (p) =>
        (cards[a].kind === 'en' &&
          cards[a].text === p.en &&
          cards[b].kind === 'zh' &&
          cards[b].text === p.zh) ||
        (cards[b].kind === 'en' &&
          cards[b].text === p.en &&
          cards[a].kind === 'zh' &&
          cards[a].text === p.zh)
    );
    // 每次翻两张 = 一次作答：翻对回电，翻错耗电（电量是「还能试几次」的资源）
    ga.answer(match);
    try {
      if (match) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(match ? 30 : [40, 40, 40]);
    } catch {}
    setTimeout(
      () => {
        setCards((prev) =>
          prev.map((c, k) => {
            if (k !== a && k !== b) return c;
            return { ...c, flipped: false, matched: match ? true : c.matched };
          })
        );
        setFlipped([]);
      },
      match ? 400 : 800
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-xl p-4 md:p-6">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={'已解锁 ' + cards.filter((c) => c.matched).length / 2 + '/' + pairCount}
      />
      <div className="grid grid-cols-4 gap-3">
        {cards.map((c, i) => (
          <button
            key={c.id}
            onClick={() => click(i)}
            disabled={c.matched || c.flipped}
            className={`aspect-square rounded-xl text-sm md:text-lg font-bold flex items-center justify-center transition ${
              c.matched
                ? 'bg-emerald-600 text-white opacity-60'
                : c.flipped
                  ? 'bg-pink-600 text-white'
                  : 'bg-gradient-to-br from-moko-violet to-moko-purple text-white hover:scale-105'
            }`}
          >
            {c.matched ? '✅' : c.flipped ? c.text : '🔑'}
          </button>
        ))}
      </div>
    </div>
  );
}
