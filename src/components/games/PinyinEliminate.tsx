'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { PAIRS, TIME, BATTERY, Card, makeDeck } from '@/lib/game-rules/pinyin-eliminate';
import { pinyinToneTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 拼音消消乐 · 拼音翻翻乐：翻牌找同音（记忆 + 拼音复现）。
// GA 化：确定性种子（同 seed 同牌序）、魔法电池（翻错更耗电）、连击回电、一局复盘。
// 2026-12-22 重做：旧版是白字紫底四宫格 + 「❓/✅」，翻牌没有正反面；
// 现在是一张能真正翻过来的牌（3D 翻面 + 配对绿牌 + 翻错抖动），
// 并补上定时器卸载清理与牌组组件的单测。
const MATCH_HOLD_MS = 500;
const MISS_HOLD_MS = 800;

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
  const [miss, setMiss] = useState<{ a: number; b: number } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [pop, setPop] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ga = useGaRun({ gameId: 'pinyin-eliminate', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    clearTimers();
    rngRef.current = makeRng(getGameSeed('pinyin-eliminate') ?? Date.now() >>> 0);
    setCards(makeDeck(rngRef.current, lv));
    setFlipped([]);
    setMiss(null);
    setTip(null);
    setPop(null);
  }, [lv, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  const { time } = useCountdown(TIME[lv], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  useUpdateEffect(() => {
    if (!done && cards.length && cards.every((c) => c.matched)) finish();
  }, [cards, done, finish]);

  const matchedPairs = cards.filter((c) => c.matched).length / 2;
  const timePct = Math.max(0, Math.min(100, (time / TIME[lv]) * 100));

  function clickCard(idx: number) {
    if (done || cards[idx].flipped || cards[idx].matched || flipped.length >= 2) return;
    recordGameAction(idx);
    // 不可变更新：先亮牌，等第二张翻开再判。
    setCards((prev) => prev.map((c, k) => (k === idx ? { ...c, flipped: true } : c)));
    const newFlipped = [...flipped, idx];
    setFlipped(newFlipped);
    setTip(null);
    setPop(null);
    setMiss(null);
    if (newFlipped.length !== 2) return;
    const [a, b] = newFlipped;
    const isMatch = cards[a].text === cards[b].text;
    const toneName = cards[a].text;
    try {
      if (isMatch) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(isMatch ? 30 : [40, 40, 40]);
    } catch {}
    // 一次翻两张 = 一次作答；失误点维度用这对牌的声调（翻错记在第一个音节上）。
    if (isMatch) {
      setPop(ga.answer(true, pinyinToneTag(toneName)));
      setTip('配对成功！' + toneName + ' × 2');
    } else {
      ga.answer(false, pinyinToneTag(toneName));
      setMiss({ a, b });
      setTip('不是同一个音节…记住它们的位置');
    }
    later(
      () => {
        setCards((prev) =>
          prev.map((c, k) => {
            if (k !== a && k !== b) return c;
            return { ...c, flipped: false, matched: isMatch ? true : c.matched };
          })
        );
        setFlipped([]);
        setMiss(null);
      },
      isMatch ? MATCH_HOLD_MS : MISS_HOLD_MS
    );
  }

  return (
    <div
      data-testid="pinyin-eliminate"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#141238] text-slate-50 ring-1 ring-white/10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#3b2a7d_0%,#241b58_52%,#141238_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-8 top-16 h-32 w-32 rounded-full bg-fuchsia-400/10 blur-2xl"
      />
      <div className="relative p-3 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-4 md:pb-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-fuchsia-300/20 px-2.5 py-1 text-[11px] font-black text-fuchsia-100 ring-1 ring-fuchsia-200/30">
            <span aria-hidden>🎴</span> 拼音翻翻乐
          </div>
          <span
            data-testid="pe-pairs"
            data-count={matchedPairs}
            className="text-[11px] font-bold tabular-nums text-slate-100"
          >
            已配对 {matchedPairs} / {pairCount}
          </span>
        </div>
        <GaHud
          tone="dark"
          battery={ga.battery}
          maxBattery={ga.maxBattery}
          score={ga.score}
          streak={ga.streak}
          time={time}
        />
        <div aria-hidden className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-300 to-fuchsia-400 transition-all"
            style={{ width: timePct + '%' }}
          />
        </div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div
            data-testid="pe-pips"
            data-count={matchedPairs}
            className="flex items-center gap-1.5"
          >
            {Array.from({ length: pairCount }, (_, i) => (
              <span
                key={i}
                data-testid={'pe-pip-' + i}
                data-lit={i < matchedPairs ? '1' : '0'}
                className={
                  'inline-block h-2 w-2 rounded-full ' +
                  (i < matchedPairs ? 'bg-emerald-400' : 'bg-white/20')
                }
              />
            ))}
          </div>
          <span
            data-testid="pe-battery"
            data-count={ga.battery}
            className="text-[11px] font-black tabular-nums text-amber-100"
          >
            ⚡ 电量 {Number.isInteger(ga.battery) ? ga.battery : ga.battery.toFixed(1)}
          </span>
        </div>
        <p className="mb-3 text-center text-[13px] font-bold text-slate-100">
          翻开两张牌，找出读音 <span className="text-amber-200">相同</span> 的两个音节！
        </p>
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {cards.map((c, i) => {
            const faceUp = c.flipped || c.matched;
            const isShake = !!miss && (miss.a === i || miss.b === i);
            return (
              <button
                key={c.id}
                data-testid={'pe-card-' + i}
                data-state={c.matched ? 'matched' : c.flipped ? 'up' : 'down'}
                data-shake={isShake ? '1' : '0'}
                data-text={c.text}
                onClick={() => clickCard(i)}
                disabled={c.matched || c.flipped || done}
                aria-label={
                  '第 ' +
                  (i + 1) +
                  ' 张牌 ' +
                  (c.matched ? '已配对 ' + c.text : c.flipped ? '已翻开 ' + c.text : '未翻开')
                }
                className={
                  'relative aspect-square [perspective:700px] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ' +
                  (isShake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
                }
              >
                <div
                  className={
                    'absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] ' +
                    (faceUp ? '[transform:rotateY(180deg)]' : '')
                  }
                >
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#6a55e0] to-[#3c2d8f] shadow-[0_4px_0_#241a66] ring-1 ring-white/25 [backface-visibility:hidden]">
                    <span aria-hidden className="text-2xl font-black text-white/85 sm:text-3xl">
                      ?
                    </span>
                  </div>
                  <div
                    className={
                      'absolute inset-0 flex items-center justify-center rounded-2xl px-0.5 [backface-visibility:hidden] [transform:rotateY(180deg)] ' +
                      (c.matched
                        ? 'bg-emerald-500 text-white shadow-[0_4px_0_#065f46] ring-1 ring-emerald-200/70'
                        : 'bg-[#fff7e6] text-[#3b1d6e] shadow-[0_4px_0_rgba(0,0,0,0.3)] ring-2 ring-amber-300')
                    }
                  >
                    <span className="text-base font-black leading-none tracking-tight sm:text-xl md:text-2xl">
                      {faceUp ? c.text : ''}
                    </span>
                  </div>
                </div>
                {c.matched && (
                  <span
                    aria-hidden
                    className="absolute -right-1 -top-1 rounded-full bg-white px-1 text-[10px] font-black text-emerald-700 shadow"
                  >
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex min-h-[2.5rem] items-center justify-center">
          {tip ? (
            <p
              data-testid="pe-tip"
              role="status"
              className={
                'flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-2xl px-3.5 py-1.5 text-[13px] font-black ring-1 animate-[celebratePop_0.3s_ease-out] ' +
                (pop !== null
                  ? 'bg-emerald-500/25 text-emerald-100 ring-emerald-300/50'
                  : 'bg-rose-500/25 text-rose-100 ring-rose-300/40')
              }
            >
              {tip}
              {pop !== null && (
                <span data-testid="pe-pop" className="text-amber-200">
                  +{pop}
                </span>
              )}
            </p>
          ) : (
            <p className="text-[11px] font-bold text-slate-200/80">
              翻错会耗电，记住翻开过的音节位置
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
