'use client';

import { prandAt } from '@/lib/deco-random';
import { useState, useMemo } from 'react';
import Image from 'next/image';
import { mokoChars } from '@/lib/moko';
import { sfxComplete, sfxClick } from '@/lib/sfx';
import { getGameLevel, setGameLevel, recordGameResult, getGameBest } from '@/lib/game-difficulty';
import { getRecentResults } from '@/lib/ga-engine';
import { playTts } from '@/lib/speak';
import { useUpdateEffect } from '@/lib/use-mount-effect';

export default function GameShell({
  gameId,
  title,
  mokoKey,
  levels,
  children,
  onScore,
}: {
  gameId: string;
  title: string;
  mokoKey: string;
  levels?: { name: string; tag: string }[];
  children: (props: {
    onFinish: (score: number) => void;
    started: boolean;
    level: number;
  }) => React.ReactNode;
  onScore?: () => void;
}) {
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const [msg, setMsg] = useState('');
  /** 🧸 镇守萌可的收官台词（结算页展示+语音同源） */
  const [mokoMsg, setMokoMsg] = useState('');
  const [level, setLevel] = useState(1);
  /** 🎮 GA 风格：结算页展示最近五次成绩（last-five-results），null=无记录 */
  const [recent, setRecent] = useState<number[] | null>(null);
  const moko = mokoChars[mokoKey] || mokoChars.lemei;
  const maxLevels = levels?.length ?? 1;

  // 五彩纸屑粒子：用 useMemo 算一次随机参数，避免每帧重算（purity 规则）
  const confetti = useMemo(
    () =>
      Array.from({ length: 12 }).map((_, i) => ({
        key: i,
        left: prandAt(i, 0) * 100 + '%',
        background: ['#FF5DA0', '#C084FC', '#60A5FA', '#FACC15', '#22D3EE', '#6EE7B7'][i % 6],
        animationDelay: prandAt(i, 1) * 0.5 + 's',
        animationDuration: 2 + prandAt(i, 2) * 2 + 's',
        width: 6 + prandAt(i, 3) * 8 + 'px',
        height: 6 + prandAt(i, 4) * 8 + 'px',
      })),
    []
  );

  // 自适应难度：开局默认档位取该游戏记忆的档位（跨局生效，纯偏好）。
  // setLevel 在这里调用是合法的初始化模式（仅挂载时运行），set-state-in-effect 规则在配置里已改为 warn。
  useUpdateEffect(() => {
    setLevel(getGameLevel(gameId));
  }, [gameId]);

  async function handleFinish(finalScore: number) {
    setScore(finalScore);
    try {
      sfxComplete();
    } catch {}
    setFinished(true);
    setStarted(false);
    // 依据本次成绩调整下一局的难度档位（发挥好升档、退步降档）。
    setLevel(recordGameResult(gameId, finalScore, maxLevels));
    // 🎮 刷新「最近五次成绩」复盘条（游戏组件已通过 pushRecentResult 落库）
    setRecent(getRecentResults(gameId));
    // 🧸 镇守萌可收官台词：按成绩给三档情绪（破纪录/不错/再接再厉）。
    // 结算页文案与语音同源；这里不 await，结算卡先出来、语音随后到。
    const best = getGameBest(gameId);
    const mood =
      finalScore > 0 && finalScore >= best ? 'record' : finalScore > 0 ? 'good' : 'tryagain';
    const m = mokoChars[mokoKey] || mokoChars.lemei;
    const mokoMsg =
      mood === 'record'
        ? `${m.name}说：哇！${finalScore} 分是新纪录！${m.line}`
        : mood === 'good'
          ? `${m.name}说：${finalScore} 分真不错，我们下次挑战更高！`
          : `${m.name}说：没关系，${m.name}陪你再玩一次！`;
    setMokoMsg(mokoMsg);
    // ⚠️ playTts 的返回值不保证是 Promise（三层 TTS 策略里部分分支返回 void，
    // 测试环境下 mock 也可能缺 then）——用 Promise.resolve 包一层再 void，
    // 语音失败/未返回都不影响结算卡。
    void Promise.resolve(playTts(mokoMsg, 'zh', { wsRate: 0.85 }));
    try {
      const res = await fetch('/api/tasks/game-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId, score: finalScore }),
      });
      const data = await res.json();
      setMsg(data.message || `获得 ${finalScore} 积分！`);
      onScore?.();
    } catch {
      setMsg(`游戏结束！获得 ${finalScore} 积分（本次仅本地记录）`);
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-3xl shadow-xl p-6 mb-6">
        <div className="flex items-center gap-4">
          <Image
            src={moko.img || '/moko/lemei.webp'}
            alt={moko.name}
            width={112}
            height={112}
            className="w-20 h-20 md:w-28 md:h-28 rounded-full border-4 border-moko-pink shadow object-cover"
          />
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-violet-900">{title}</h1>
            <p className="text-gray-600 font-medium">
              {moko.name}：{moko.line}
            </p>
          </div>
        </div>
      </div>

      {!started && !finished && (
        <div className="text-center py-10">
          {levels && levels.length > 0 && (
            <div className="mb-6">
              <p className="text-gray-600 mb-3">选择关卡：</p>
              <div className="flex flex-wrap justify-center gap-3">
                {levels.map((lv, i) => {
                  const n = i + 1;
                  const active = level === n;
                  return (
                    <button
                      key={n}
                      onClick={() => {
                        setLevel(n);
                        setGameLevel(gameId, n);
                      }}
                      className={`tap px-5 py-3 rounded-2xl font-bold shadow transition border-2 ${
                        active
                          ? 'border-moko-rose bg-moko-rose/10 text-rose-700 scale-105'
                          : 'border-gray-200 text-gray-600 hover:border-moko-pink'
                      }`}
                    >
                      <div className="text-lg">
                        第 {n} 关 · {lv.name}
                      </div>
                      <div className="text-xs font-normal mt-0.5 opacity-80">{lv.tag}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="text-lg text-gray-700 mb-6">准备好接受挑战了吗？完成后可以获得积分哦！</p>
          <button
            onClick={() => {
              try {
                sfxClick();
              } catch {}
              setStarted(true);
            }}
            className="tap px-10 py-4 bg-gradient-to-r from-moko-rose to-moko-pink text-white text-xl font-extrabold rounded-full shadow-lg hover:scale-105 transition"
          >
            开始游戏 ▶
          </button>
        </div>
      )}

      {started && children({ onFinish: handleFinish, started, level })}

      {finished && (
        <div className="text-center bg-white rounded-3xl shadow-xl p-8 relative overflow-hidden">
          {/* 五彩纸屑粒子 */}
          {confetti.map((c) => (
            <div
              key={c.key}
              className="confetti"
              style={{
                left: c.left,
                background: c.background,
                animationDelay: c.animationDelay,
                animationDuration: c.animationDuration,
                width: c.width,
                height: c.height,
              }}
            />
          ))}
          <div className="celebrate-pop">
            <div className="text-7xl mb-4">🎉</div>
            <h2 className="text-3xl font-extrabold text-violet-900 mb-2">太棒了！</h2>
            <p className="text-xl text-rose-600 font-bold mb-4">{msg || `获得 ${score} 积分！`}</p>
            {/* 🧸 镇守萌可的收官：立绘+台词（比通用 🎉 多一层「伙伴见证」） */}
            <div className="flex items-center justify-center gap-3 mb-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={moko.img || '/moko/lemei.webp'}
                alt={moko.name}
                className="w-12 h-12 rounded-full border-2 border-moko-pink object-cover animate-bounce"
              />
              <p className="text-sm font-bold text-violet-900 bg-moko-pink/10 rounded-2xl px-4 py-2 max-w-xs text-left">
                {mokoMsg}
              </p>
            </div>
            <p className="text-sm text-gray-500 mb-2">
              🏆 历史最高分：{Math.max(getGameBest(gameId), score)} 分
            </p>
            {/* 🎮 最近五次成绩：每次挑战的留痕，孩子能看到自己的轨迹 */}
            {recent && recent.length > 0 && (
              <div className="flex items-center justify-center gap-2 mb-4 flex-wrap">
                <span className="text-xs font-bold text-gray-400">最近五次</span>
                {recent.map((s, i) => (
                  <span
                    key={i}
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      s >= Math.max(getGameBest(gameId), score)
                        ? 'bg-moko-yellow/30 text-amber-700'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
            <div className="flex justify-center gap-3">
              <button
                onClick={() => {
                  setFinished(false);
                  setStarted(true);
                  setScore(0);
                  setMsg('');
                  setMokoMsg('');
                }}
                className="tap px-8 py-3 bg-sky-700 text-white rounded-full font-bold shadow hover:scale-105 transition"
              >
                🔄 再玩一次
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
