'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { speakPinyin } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { TONES, Item, pickItem, LEVEL_TIME, BATTERY } from '@/lib/game-rules/tone-detective';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 声调侦探：听一个音节，选出第几声。GA 化：确定性种子 + 电量 + 连击 + 复盘。
export default function ToneDetective({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 3301 + 5;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子挑题，挂载后换种子。
  const [item, setItem] = useState<Item>(() => pickItem(makeRng(baseSeed), lv));
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean } | null>(null);
  const ga = useGaRun({ gameId: 'tone-detective', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('tone-detective') ?? Date.now() >>> 0);
    setItem(pickItem(rngRef.current, lv));
  }, [lv]);

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  const { time } = useCountdown(LEVEL_TIME[lv - 1], !done, finish);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  // 每题自动朗读一次目标音节（借同音汉字发音，声调天然正确）。
  useEffect(() => {
    speakPinyin(item.syl, item.tone, item.han);
  }, [item]);

  function choose(t: number) {
    if (done || feedback) return;
    recordGameAction(t);
    const ok = t === item.tone;
    setFeedback({ ok });
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
    setTimeout(
      () => {
        setFeedback(null);
        setItem(pickItem(rngRef.current, lv));
      },
      ok ? 700 : 1100
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-xl p-6 text-center">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
      />
      <p className="text-lg text-gray-600 mb-2">👂 听一听，选一选这是第几声</p>
      <button
        onClick={() => speakPinyin(item.syl, item.tone, item.han)}
        className="mx-auto mb-3 w-20 h-20 rounded-full bg-pink-600 text-white text-4xl shadow hover:scale-105 transition flex items-center justify-center"
        aria-label="再听一次"
      >
        🔊
      </button>
      <div className="text-xl text-gray-500 mb-4">音节：{item.syl}</div>
      <div className="grid grid-cols-2 gap-3 mb-3">
        {TONES.map((x) => (
          <button
            key={x.t}
            onClick={() => choose(x.t)}
            disabled={!!feedback}
            className={`py-5 rounded-2xl text-4xl font-black shadow transition ${
              feedback && x.t === item.tone
                ? 'bg-emerald-600 text-white'
                : feedback && !feedback.ok && x.t !== item.tone
                  ? 'bg-gray-200 text-gray-600'
                  : 'bg-gradient-to-r from-moko-purple to-moko-violet text-white hover:scale-105'
            }`}
          >
            {x.mark}
            <div className="text-sm font-normal mt-1">{x.label}</div>
          </button>
        ))}
      </div>
      {feedback && (
        <p className={`text-lg font-bold ${feedback.ok ? 'text-green-600' : 'text-red-500'}`}>
          {feedback.ok
            ? '✅ 答对啦，电量回了一点'
            : `再听一遍～正确答案：${item.marked}（${item.han}）`}
        </p>
      )}
    </div>
  );
}
