'use client';

/**
 * 声音记忆（sound-memory）
 *
 * 听一串鼓点，用同样的鼓敲回来。
 * GA 化：确定性鼓点序列、耳力电量（顺序错耗电）、连击加分、每关长度递增。
 * 机关：四只萌可鼓（DrumPad）代替数字键盘 —— 听的是鼓、敲的也是鼓，
 * 孩子不用在「声音」和「数字」之间来回翻译。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh, praise } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';
import { playDrum } from '@/lib/drum';
import { DrumPad } from '@/components/machines/DrumPad';

import { TOTAL_ROUNDS, BATTERY, PAD_COUNT, Rng, makeSeq } from '@/lib/game-rules/sound-memory';
import { beatMissTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

const PAD_FACES = ['🐰', '🐻', '🐼', '🦊'];
const PAD_CHIP = ['bg-rose-500', 'bg-orange-500', 'bg-emerald-500', 'bg-blue-500'];

/** 回放节奏：亮一下 440ms、间隔 120ms，一串 5 下约 2.8 秒 */
const LIT_MS = 440;
const GAP_MS = 120;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function SoundMemory({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const baseLen = level === 1 ? 3 : level === 2 ? 4 : 5;
  const baseSeed = baseLen * 1709 + 41;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子生成鼓点，挂载后换种子。
  const [seq, setSeq] = useState<number[]>(() => makeSeq(makeRng(baseSeed), baseLen));
  const [round, setRound] = useState(0);
  const [input, setInput] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const [result, setResult] = useState<'idle' | 'wrong'>('idle');
  const [done, setDone] = useState(false);
  const wrongTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 答对计 20 分打底，连击再叠加（GA 的「连对更值钱」）
  const ga = useGaRun({ gameId: 'sound-memory', onFinish, base: 20, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(getGameSeed('sound-memory') ?? Date.now() >>> 0);
    setSeq(makeSeq(rngRef.current, baseLen));
    setRound(0);
  }, [baseLen]);

  useEffect(
    () => () => {
      if (wrongTimer.current) clearTimeout(wrongTimer.current);
    },
    []
  );

  const finish = useCallback(() => {
    if (ga.isFinished()) return;
    setDone(true);
    ga.finish();
  }, [ga]);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  /** 把一串鼓点放给孩子听：亮灯 + 出声，一下一下来 */
  async function play(list: number[] = seq) {
    if (playing || done) return;
    setPlaying(true);
    for (const pad of list) {
      setLit(pad);
      playDrum(pad);
      await sleep(LIT_MS);
      setLit(null);
      await sleep(GAP_MS);
    }
    setPlaying(false);
  }

  // 进入每一关自动放一遍。play 依赖 playing/done/seq，直接放进依赖会让
  // 「play 改 playing → play 换身份 → effect 重跑」自激，所以用 ref 转发最新实现：
  // 触发只跟 round/seq 变，执行时拿到的永远是最新闭包。
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });
  useEffect(() => {
    const t = setTimeout(() => {
      void playRef.current();
    }, 400);
    return () => clearTimeout(t);
  }, [round, seq]);

  function tapPad(pad: number) {
    if (playing || result !== 'idle' || done) return;
    if (input.length >= seq.length) return;
    setInput((arr) => [...arr, pad]);
  }

  function submit() {
    if (input.length !== seq.length || done) return;
    recordGameAction([...input]);
    const ok = input.every((d, i) => d === seq[i]);
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {
      /* 忽略 */
    }
    // 失误点维度：从第几拍开始记错
    ga.answer(ok, beatMissTag(seq, input));
    if (ok) {
      praise();
      setTimeout(() => {
        if (round + 1 >= TOTAL_ROUNDS) {
          finish();
        } else {
          const nextLen = baseLen + Math.floor((round + 1) / 2);
          setRound((x) => x + 1);
          setSeq(makeSeq(rngRef.current, nextLen));
          setInput([]);
          setResult('idle');
        }
      }, 1100);
    } else {
      setResult('wrong');
      speakZh('顺序不太对，再听一次，记住它～', 0.85);
      if (wrongTimer.current) clearTimeout(wrongTimer.current);
      wrongTimer.current = setTimeout(() => {
        setInput([]);
        setResult('idle');
        void play();
      }, 1600);
    }
  }

  function backspace() {
    if (playing) return;
    setInput((arr) => arr.slice(0, -1));
  }

  return (
    <div className="space-y-4 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] md:pb-0">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={Math.min(round + 1, TOTAL_ROUNDS) + '/' + TOTAL_ROUNDS + ' · 长度 ' + seq.length}
      />
      <div className="rounded-2xl p-3 bg-gradient-to-br from-moko-violet to-moko-blue text-white text-center shadow">
        <p className="font-bold">👂 聪明萌可：仔细听鼓点，用同样的鼓敲回来！</p>
      </div>

      <div className="flex justify-center gap-3">
        <button
          onClick={() => {
            void play();
          }}
          disabled={playing}
          className="px-5 py-2 rounded-full bg-purple-600 text-white font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          🔊 {playing ? '播放中…' : '再听一次'}
        </button>
      </div>

      {/* 输入显示：敲了哪只鼓，就出现哪只萌可的脸 */}
      <div
        data-testid="drum-input"
        className="rounded-2xl p-4 bg-white shadow border-2 border-moko-blue/20 flex items-center justify-center gap-3 min-h-[60px]"
      >
        {input.length === 0 ? (
          <span className="text-gray-500 text-sm">听完鼓点，按顺序敲下面的鼓～</span>
        ) : (
          input.map((d, i) => (
            <span
              key={i}
              className={
                'w-10 h-10 rounded-xl text-white text-2xl flex items-center justify-center shadow ' +
                (PAD_CHIP[d] ?? PAD_CHIP[0])
              }
            >
              {PAD_FACES[d] ?? PAD_FACES[0]}
            </span>
          ))
        )}
      </div>

      {result === 'wrong' && (
        <p className="text-center font-bold text-red-500">💡 再听一次，记住顺序哦～</p>
      )}

      <DrumPad
        pads={PAD_COUNT}
        lit={lit}
        disabled={playing || done || input.length >= seq.length || result !== 'idle'}
        onHit={tapPad}
      />

      <div className="flex justify-center gap-3">
        <button
          data-testid="drum-back"
          onClick={backspace}
          disabled={playing || input.length === 0}
          className="px-5 py-2 rounded-full bg-gray-100 text-gray-600 font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          ⌫ 退一格
        </button>
        <button
          data-testid="drum-submit"
          onClick={submit}
          disabled={playing || input.length !== seq.length}
          className="px-6 py-2 rounded-full bg-pink-600 text-white font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          ✅ 提交
        </button>
      </div>
    </div>
  );
}
