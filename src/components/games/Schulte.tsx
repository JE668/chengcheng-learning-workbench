'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import GameStage from './GameStage';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useUpdateEffect } from '@/lib/use-mount-effect';

import { Rng, makeGrid, SIZE, BASE, BATTERY } from '@/lib/game-rules/schulte';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 舒尔特方格：按顺序点出 1→N，训练专注力与视觉搜索。计时越短得分越高。
// GA 化：确定性牌面（?seed= 复现同一盘）、专注电量（点错才耗电、点对回电）、一局复盘。
export default function Schulte({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const size = SIZE[lv - 1];
  const base = BASE[lv - 1];
  const baseSeed = lv * 991 + 31;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子摆盘，挂载后换种子。
  const [grid, setGrid] = useState<number[]>(() => makeGrid(makeRng(baseSeed), size));
  const [done, setDone] = useState<number[]>([]);
  const [next, setNext] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const ga = useGaRun({ gameId: 'schulte', onFinish, maxBattery: BATTERY });

  /**
   * 重开一局（「换一批」按钮用），并在 size 变化时被下面的 effect 调用。
   *
   * ## 为什么按 size 重开
   * grid 若用 useState 惰性初始化，初始化函数**只在挂载时执行一次**。若本组件
   * 挂载后被换成另一个 level：size 由 3 变 4 → 完成条件变成 16，但 grid 仍只有
   * 9 个数 → 点到 9 之后 next=10，界面上没有 10，完成条件永不成立 → 卡死。
   *
   * ## 实测结论（重要，别被上面吓到）
   * 这条路径**当前不可达**：GameShell 只在 started=true 时渲染关卡组件，level 在那
   * 之前已定；结束时 setStarted(false) 先卸载，「再玩一次」才重新挂载。
   * schulte-gameshell.test.tsx 用两条真实路径验证过：原始代码同样通过。
   *
   * 所以这不是在修线上故障，而是让组件对**自己的 props** 负责。顺带「换一批」也需要它。
   */
  const restart = useCallback(() => {
    rngRef.current = makeRng(getGameSeed('schulte') ?? Date.now() >>> 0);
    setGrid(makeGrid(rngRef.current, size));
    setDone([]);
    setNext(1);
    setElapsed(0);
    setFinished(false);
    setMistakes(0);
    ga.reset();
  }, [size, ga]);

  // 关卡（size）变化即重开一局
  useEffect(() => {
    restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在关卡变化时重开
  }, [size]);

  useEffect(() => {
    if (finished) return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [finished]);

  const finish = useCallback(
    (bonus: number) => {
      if (ga.isFinished()) return;
      setFinished(true);
      ga.finish(bonus);
    },
    [ga]
  );

  useUpdateEffect(() => {
    if (!finished && ga.battery <= 0) {
      // 电量耗尽：按已完成进度折算，避免「点错几次就一分没有」
      const partial = Math.round((done.length / (size * size)) * (base / 2));
      finish(Math.max(0, partial));
    }
  }, [ga.battery, finished, done.length, size, base, finish]);

  function tap(n: number) {
    if (finished) return;
    recordGameAction(n);
    if (n === next) {
      const d = [...done, n];
      setDone(d);
      try {
        sfxCorrect();
      } catch {}
      // 点对不额外加分（分数由用时 + 失误算出），但回电
      ga.answer(true);
      if (d.length === size * size) {
        finish(Math.max(30, base - elapsed - mistakes * 5));
      } else {
        setNext(next + 1);
      }
    } else {
      setMistakes((m) => m + 1);
      try {
        sfxWrong();
        navigator.vibrate?.([30, 30, 30]);
      } catch {}
      ga.answer(false);
    }
  }

  const fmt =
    String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');

  return (
    <GameStage tone="felt" className="p-6 text-center">
      <GaHud
        tone="light"
        battery={ga.battery}
        maxBattery={ga.maxBattery}
        score={ga.score}
        streak={ga.streak}
        extra={'下一个 ' + next}
      />
      <div className="mb-3 font-bold text-[#5b4032]">⏱️ {fmt}</div>
      <p className="mb-4 text-lg text-[#6b5040]">
        按顺序点出 <span className="font-extrabold text-[#2f6b8a]">1 → {size * size}</span>
        ，越快越好！
      </p>
      <div
        className="grid gap-2 mx-auto"
        style={{ gridTemplateColumns: 'repeat(' + size + ', minmax(0, 1fr))', maxWidth: 360 }}
      >
        {grid.map((n) => {
          const isDone = done.includes(n);
          const isNext = n === next;
          return (
            <button
              key={n}
              data-testid={'schulte-cell-' + n}
              data-done={isDone ? '1' : '0'}
              onClick={() => tap(n)}
              className={
                'aspect-square rounded-2xl text-2xl md:text-3xl font-black flex items-center justify-center transition ' +
                (isDone
                  ? 'bg-[#c9e8d5] text-[#225c48] opacity-70 shadow-[0_2px_0_#a9d6bd]'
                  : isNext
                    ? 'scale-105 bg-gradient-to-b from-[#ffd27a] to-[#f2a66a] text-[#4a2c1c] shadow-[0_4px_0_#c97c48]'
                    : 'bg-white text-[#4f3a2c] shadow-[0_3px_0_#e2c9ae] ring-1 ring-[#f0dcc8] hover:scale-105 active:translate-y-0.5')
              }
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          onClick={restart}
          className="rounded-full bg-white px-5 py-2 font-bold text-[#5b4032] shadow-[0_3px_0_#e2c9ae] ring-1 ring-[#f0dcc8] transition hover:bg-[#fdf3e7] active:scale-95"
        >
          🔀 换一批
        </button>
      </div>
      {mistakes > 0 && (
        <p className="mt-3 text-sm text-[#6b5040]">点错 {mistakes} 次（会扣一点分）</p>
      )}
    </GameStage>
  );
}
