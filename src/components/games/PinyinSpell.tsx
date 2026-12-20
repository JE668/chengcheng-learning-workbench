'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { speakPinyin } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { LEVEL_TIME, BATTERY, Q, makeQ, spellTag } from '@/lib/game-rules/pinyin-spell';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { PinyinBlocks } from '@/components/machines/PinyinBlocks';

export default function PinyinSpell({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 4507 + 11;
  const rngRef = useRef(makeRng(baseSeed));
  // 首帧确定性：固定种子出题（SSR 一致性），挂载后换 URL 种子 / 时间种子。
  const [q, setQ] = useState<Q>(() => makeQ(makeRng(baseSeed)));
  const [done, setDone] = useState(false);
  // 机关不会玩时退回按钮选：老师/家长陪同，或键盘操作不便时用
  const [plain, setPlain] = useState(false);
  const ga = useGaRun({ gameId: 'pinyin-spell', onFinish, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('pinyin-spell') ?? Date.now() >>> 0);
    setQ(makeQ(rngRef.current));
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

  // 每题自动朗读一次（借同音汉字发音，声调天然正确）。
  useEffect(() => {
    speakPinyin(q.target, q.t + 1, q.han[q.t]);
  }, [q]);

  function pick(form: string) {
    if (done) return;
    recordGameAction(form);
    const ok = form === q.target;
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok, spellTag(q));
    setQ(makeQ(rngRef.current));
  }

  return (
    <GameStage className="p-6 text-center">
      <GaHud
        tone="dark"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        time={time}
      />
      <p className="text-base text-white/60 mb-3">声母 ＋ 韵母(带声调) ＝ 拼出一个音节</p>
      <div className="text-3xl md:text-4xl font-black text-amber-100 mb-2 py-3">
        {q.init} ＋ {q.toneFinal} ＝ ?
      </div>
      <button
        onClick={() => speakPinyin(q.target, q.t + 1, q.han[q.t])}
        className="mb-4 text-3xl"
        aria-label="听一听"
      >
        🔊
      </button>
      {plain ? (
        <div className="grid grid-cols-2 gap-3">
          {q.options.map((f) => (
            <button
              key={f}
              onClick={() => pick(f)}
              className="py-5 rounded-2xl bg-gradient-to-r from-moko-purple to-moko-violet text-white text-3xl font-black shadow hover:scale-105 active:scale-95 transition"
            >
              {f}
            </button>
          ))}
        </div>
      ) : (
        <PinyinBlocks
          init={q.init}
          final={q.toneFinal}
          options={q.options}
          locked={done}
          onAnswer={pick}
        />
      )}
      <button
        type="button"
        data-testid="machine-fallback"
        onClick={() => setPlain((v) => !v)}
        className="mt-3 text-xs font-bold text-white/60 underline"
      >
        {plain ? '回到拼音积木' : '不会玩这个机关？换成按钮选'}
      </button>
      {ga.lowBattery && (
        <p className="mt-3 text-sm font-bold text-rose-300">🪫 电量用完了，本局结算</p>
      )}
    </GameStage>
  );
}
