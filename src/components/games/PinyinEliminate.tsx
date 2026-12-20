'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { PAIRS, TIME, BATTERY, Card, makeDeck } from '@/lib/game-rules/pinyin-eliminate';
import { pinyinToneTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 拼音消消乐：翻牌找同音（记忆 + 拼音复现）。
// GA 化：确定性种子（同 seed 同牌序）、魔法电池（翻错更耗电）、连击回电、一局复盘。
export default function PinyinEliminate({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const pairCount = PAIRS[lv];
  const baseSeed = lv * 2203 + 13;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子发牌，挂载后换种子重发。
  const [cards, setCards] = useState<Card[]>(() => makeDeck(makeRng(baseSeed), lv));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const ga = useGaRun({ gameId: 'pinyin-eliminate', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('pinyin-eliminate') ?? Date.now() >>> 0);
    setCards(makeDeck(rngRef.current, lv));
    setFlipped([]);
  }, [lv]);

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

  function clickCard(idx: number) {
    if (done || cards[idx].flipped || cards[idx].matched || flipped.length >= 2) return;
    recordGameAction(idx);
    // ⚠️ 不可变更新 + 函数式 setState：避免 ① 就地改 state 对象，
    // ② setTimeout 回调基于点击时的旧闭包把过期状态写回。
    setCards((prev) => prev.map((c, k) => (k === idx ? { ...c, flipped: true } : c)));
    const newFlipped = [...flipped, idx];
    setFlipped(newFlipped);
    if (newFlipped.length !== 2) return;
    const [a, b] = newFlipped;
    const isMatch = cards[a].text === cards[b].text;
    // 一次翻两张 = 一次作答：翻对回电，翻错耗电。
    try {
      if (isMatch) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(isMatch ? 30 : [40, 40, 40]);
    } catch {}
    // 失误点维度：翻错的那一对属于哪一声，复盘就点哪一声
    ga.answer(isMatch, pinyinToneTag(cards[a].text));
    setTimeout(
      () => {
        setCards((prev) =>
          prev.map((c, k) => {
            if (k !== a && k !== b) return c;
            return { ...c, flipped: false, matched: isMatch ? true : c.matched };
          })
        );
        setFlipped([]);
      },
      isMatch ? 500 : 800
    );
  }

  return (
    <GameStage className="p-4 md:p-6">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
        extra={'已消除 ' + cards.filter((c) => c.matched).length / 2 + '/' + pairCount}
      />
      <div className="grid grid-cols-4 gap-3 md:gap-4">
        {cards.map((c, i) => (
          <button
            key={c.id}
            onClick={() => clickCard(i)}
            disabled={c.matched || c.flipped}
            className={`aspect-square rounded-2xl text-2xl md:text-3xl font-extrabold flex items-center justify-center transition ${
              c.matched
                ? 'bg-emerald-600 text-white opacity-60'
                : c.flipped
                  ? 'bg-pink-600 text-white shadow-inner'
                  : 'bg-gradient-to-br from-moko-purple to-moko-violet text-white shadow hover:scale-105'
            }`}
          >
            {c.matched ? '✅' : c.flipped ? c.text : '❓'}
          </button>
        ))}
      </div>
    </GameStage>
  );
}
