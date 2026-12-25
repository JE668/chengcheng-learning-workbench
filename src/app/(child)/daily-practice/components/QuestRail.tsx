'use client';

import type { QuestStationKey } from '@/lib/game-rules/daily-quest';

/** 一站的状态：已通过 / 正在打 / 还没到 */
export type RailStation = {
  key: QuestStationKey;
  name: string;
  icon: string;
  grad: string;
  total: number;
  correct: number;
  passed: boolean;
  current: boolean;
};

/**
 * 🏁 闯关轨道：三科三站串成一条线，孩子一眼看到「走到哪、哪站已经过关」。
 *
 * 与 45 个小游戏的「关卡选择」不同，这里的三站是**同一天里必须走完**的路线，
 * 所以画成一条轨道而不是并列的卡片：站与站之间的连线跟着进度点亮。
 */
export function QuestRail({
  stations,
  index,
  total,
}: {
  stations: RailStation[];
  index: number;
  total: number;
}) {
  return (
    <div data-testid="quest-rail" className="mb-3 rounded-3xl bg-white/85 shadow px-3 py-2.5">
      <div className="flex items-center justify-between text-xs font-bold text-[#6b5040] mb-1.5">
        <span className="text-[#5b4032]">🏁 今日闯关 · 三站</span>
        <span data-testid="quest-step" className="tabular-nums">
          第 {index + 1} / {total} 题
        </span>
      </div>
      <div className="flex items-center">
        {stations.map((station, i) => {
          const state = station.passed ? 'passed' : station.current ? 'current' : 'todo';
          const done = station.passed;
          return (
            <div key={station.key} className="flex items-center flex-1 min-w-0 last:flex-none">
              <div
                data-testid={'quest-station-' + station.key}
                data-state={state}
                className="flex flex-col items-center min-w-0"
              >
                <div
                  className={
                    'w-10 h-10 rounded-full flex items-center justify-center text-lg shadow transition ' +
                    (done
                      ? 'bg-[#84c9a9] text-[#4a2c1c]'
                      : state === 'current'
                        ? 'bg-gradient-to-br ' +
                          station.grad +
                          ' text-white animate-[mokoBounce_1.2s_ease-in-out_infinite]'
                        : 'bg-[#f6e7d6] text-[#8a7565]')
                  }
                >
                  {done ? '✅' : station.icon}
                </div>
                <div className="text-[11px] font-bold text-[#5b4032] mt-0.5">{station.name}</div>
                <div className="text-[10px] text-[#8a7565] tabular-nums">
                  {station.correct}/{station.total}
                </div>
              </div>
              {i < stations.length - 1 && (
                <div
                  className={
                    'flex-1 h-1 rounded-full mx-1 transition-all ' +
                    (done ? 'bg-[#84c9a9]' : 'bg-[#f0e2d3]')
                  }
                />
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-[#6b5040] mt-1.5 text-center">
        💡 每站答对 80% 就点亮（允许错 1~2 题），做错可以重选哦～
      </p>
    </div>
  );
}
