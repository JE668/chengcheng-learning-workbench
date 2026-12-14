'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh, praise, playTtsEnd } from '@/lib/speak';
import { makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

const TOTAL_ROUNDS = 5;
const BATTERY = 10;

type Rng = ReturnType<typeof makeRng>;

/** 生成一串数字（确定性）。 */
export function makeSeq(rng: Rng, len: number): number[] {
  const s: number[] = [];
  for (let i = 0; i < len; i++) s.push(rng.int(0, 9));
  return s;
}

// 声音记忆：听一串数字，按顺序点出来。
// GA 化：确定性数字串、耳力电量（顺序点错耗电，听对回电）、连击 +20 起、
// 一局复盘（每关长度递增，越到后面越难）。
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
  // 首帧确定性（SSR 一致性）：固定种子生成数字串，挂载后换种子。
  const [seq, setSeq] = useState<number[]>(() => makeSeq(makeRng(baseSeed), baseLen));
  const [round, setRound] = useState(0);
  const [input, setInput] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<'idle' | 'wrong'>('idle');
  const [done, setDone] = useState(false);
  const wrongTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 答对计 20 分打底，连击再叠加（GA 的「连对更值钱」）
  const ga = useGaRun({ gameId: 'sound-memory', onFinish, base: 20, maxBattery: BATTERY });

  useEffect(() => {
    rngRef.current = makeRng(seedFromUrl() ?? Date.now() >>> 0);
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

  async function play() {
    if (playing || done) return;
    setPlaying(true);
    const digits = seq.map(String);
    // 先整体播报一遍（带顿号分隔），让孩子知道共有几位数字
    await playTtsEnd('请记住这一串数字：' + digits.join('、'), 'zh', { wsRate: 0.7 });
    // 再逐位朗读，每位之间留停顿，方便按顺序记忆
    for (const d of digits) {
      await playTtsEnd(d, 'zh', { wsRate: 0.6, pauseMs: 400 });
      // 兼容 Web Speech 降级路径（它不读 pauseMs 静音），统一补一个短停顿
      await new Promise((r) => setTimeout(r, 250));
    }
    setPlaying(false);
  }

  // 进入每一关自动播一次。play 依赖 playing/done/seq，直接放进依赖会让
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

  function tapDigit(d: number) {
    if (playing || result !== 'idle' || done) return;
    if (input.length >= seq.length) return;
    setInput((arr) => [...arr, d]);
  }

  function submit() {
    if (input.length !== seq.length || done) return;
    const ok = input.every((d, i) => d === seq[i]);
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    ga.answer(ok);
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
        play();
      }, 1600);
    }
  }

  function backspace() {
    if (playing) return;
    setInput((arr) => arr.slice(0, -1));
  }

  return (
    <div className="space-y-4">
      <GaHud
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={Math.min(round + 1, TOTAL_ROUNDS) + '/' + TOTAL_ROUNDS + ' · 长度 ' + seq.length}
      />
      <div className="rounded-2xl p-3 bg-gradient-to-br from-moko-violet to-moko-blue text-white text-center shadow">
        <p className="font-bold">👂 睿智萌可：仔细听数字，按顺序点出来！</p>
      </div>

      <div className="flex justify-center gap-3">
        <button
          onClick={play}
          disabled={playing}
          className="px-5 py-2 rounded-full bg-purple-600 text-white font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          🔊 {playing ? '播放中…' : '再听一次'}
        </button>
      </div>

      {/* 输入显示 */}
      <div className="rounded-2xl p-4 bg-white shadow border-2 border-moko-blue/20 flex items-center justify-center gap-3 min-h-[60px]">
        {input.length === 0 ? (
          <span className="text-gray-500 text-sm">听完数字，按顺序点下面的键盘～</span>
        ) : (
          input.map((d, i) => (
            <span
              key={i}
              className="w-10 h-10 rounded-xl bg-sky-700 text-white font-black text-2xl flex items-center justify-center shadow"
            >
              {d}
            </span>
          ))
        )}
      </div>

      {result === 'wrong' && (
        <p className="text-center font-bold text-red-500">💡 再听一次，记住顺序哦～</p>
      )}

      {/* 数字键盘 */}
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, d) => (
          <button
            key={d}
            onClick={() => tapDigit(d)}
            disabled={playing || input.length >= seq.length}
            className="py-4 rounded-2xl font-black text-2xl shadow bg-white text-sky-700 border-2 border-moko-blue/30 active:scale-95 transition disabled:opacity-50"
          >
            {d}
          </button>
        ))}
      </div>

      <div className="flex justify-center gap-3">
        <button
          onClick={backspace}
          disabled={playing || input.length === 0}
          className="px-5 py-2 rounded-full bg-gray-100 text-gray-600 font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          ⌫ 退一格
        </button>
        <button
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
