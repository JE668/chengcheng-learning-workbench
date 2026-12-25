'use client';

import { useMemo, useState } from 'react';

import { SAFETY_TIPS } from '@/lib/study-data/life';

import { useModuleProgress } from '@/lib/module-progress';
import { speakZh, praise } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMistakeLogger } from '@/lib/mistake-logger';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 软软萌可的安全小课堂（综合内容，挂语文模块）
 * 情景 + 做法判断（对/不对），答错由软软萌可讲解正确做法。
 */
export function SafetyModule() {
  const { record } = useModuleProgress('chinese', 'safety');
  const logM = useMistakeLogger();
  const order = useMemo(() => shuffle(SAFETY_TIPS.map((_, i) => i)), []);
  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [rightCount, setRightCount] = useState(0);
  const [done, setDone] = useState(false);

  const item = SAFETY_TIPS[order[pos]];

  function pick(v: boolean) {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === item.isSafe;
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {}
    if (ok) {
      praise();
      setRightCount((c) => c + 1);
    } else {
      speakZh(item.tip, 0.9);
      logM({
        subject: '语文',
        kind: '安全常识',
        prompt: item.statement,
        answer: item.isSafe ? '对，安全' : '不对，危险',
        wrong: v ? '对，安全' : '不对，危险',
      });
    }
    // 显示提示后自动进入下一题
    setTimeout(() => {
      if (pos + 1 >= order.length) {
        setDone(true);
        const rightTotal = rightCount + (v === item.isSafe ? 1 : 0);
        record(Math.min(3, Math.ceil(rightTotal / 4)), { correct: rightTotal, total: 12 });
      } else {
        setPicked(null);
        setPos(pos + 1);
      }
    }, 2600);
  }

  function restart() {
    setPos(0);
    setPicked(null);
    setRightCount(0);
    setDone(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#84c9a9] to-[#7fc9c0] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">🌸💪</div>
        <h2 className="text-2xl font-black">软软萌可的安全小课堂</h2>
        <p className="text-sm opacity-90 mt-1">
          软软萌可：轻轻的，慢慢来～先看看怎么做才安全。 正正萌可：敬礼！安全第一！
        </p>
      </div>

      {done ? (
        <div className="rounded-3xl p-8 bg-white shadow-lg border-2 border-[#84c9a9]/40 text-center">
          <div className="text-5xl mb-2">🌸🎉</div>
          <h3 className="text-xl font-black text-[#2f6b55] mb-1">安全小卫士，你真棒！</h3>
          <p className="text-[#6b5040] mb-4">
            一共答对了 {rightCount} / {SAFETY_TIPS.length} 题
          </p>
          <button
            onClick={restart}
            className="px-6 py-2.5 rounded-full bg-[#3f8a6c] text-white font-black shadow active:scale-95 transition"
          >
            🔄 再来一轮
          </button>
        </div>
      ) : (
        <div className="rounded-3xl p-5 bg-white shadow-lg border-2 border-[#84c9a9]/40">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#6b5040]">
              {item.emoji} <span className="text-[#6b5040]">{item.scenario}</span>
            </span>
            <span className="text-xs font-bold text-[#2f6b55]">
              {pos + 1} / {order.length}
            </span>
          </div>
          <p className="text-lg font-black text-[#5b4032] mb-4">{item.statement}</p>
          <p className="text-sm text-[#6b5040] mb-3">这个做法安全吗？</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => pick(true)}
              disabled={picked !== null}
              className={`py-3 rounded-2xl font-black text-lg transition ${
                picked === true
                  ? item.isSafe
                    ? 'bg-[#7fbf9e] text-[#4a2c1c] shadow scale-[1.02]'
                    : 'bg-red-300 text-white'
                  : 'bg-[#84c9a9]/15 text-[#2f6b55] border-2 border-[#84c9a9]/40 active:scale-95'
              }`}
            >
              ✅ 对，安全
            </button>
            <button
              onClick={() => pick(false)}
              disabled={picked !== null}
              className={`py-3 rounded-2xl font-black text-lg transition ${
                picked === false
                  ? !item.isSafe
                    ? 'bg-[#7fbf9e] text-[#4a2c1c] shadow scale-[1.02]'
                    : 'bg-red-300 text-white'
                  : 'bg-red-50 text-red-400 border-2 border-red-200 active:scale-95'
              }`}
            >
              ❌ 不对，危险
            </button>
          </div>
          {picked !== null && (
            <div className="mt-4 rounded-2xl bg-[#84c9a9]/10 p-3 text-sm">
              <p className="font-bold text-[#2f6b55]">🌸 软软萌可说：</p>
              <p className="text-[#6b5040]">{item.tip}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
