'use client';

import type { StagePlan } from '@/lib/game-rules/daily-stage';

/**
 * 🗺️ 今日关卡图：六关串成一张地图，孩子一眼看到「今天有几关、走到哪、哪关拿了星」。
 *
 * 与 45 个小游戏的关卡选择不同，这里的六关是**同一天里必须走完**的路线：
 * 已通关的关显示星数，当前关发光，后面的关先锁着 —— 一次只专注一关。
 */
export function StageMap({
  stages,
  stars,
  currentIndex,
  streak,
  dateLabel,
  onStart,
  onPick,
}: {
  stages: StagePlan[];
  /** 每关星数，0 = 还没通关 */
  stars: number[];
  currentIndex: number;
  streak: number;
  dateLabel: string;
  onStart: () => void;
  onPick: (stageIndex: number) => void;
}) {
  const cleared = stars.filter((s) => s > 0).length;
  const totalStars = stars.reduce((a, b) => a + b, 0);
  return (
    <div data-testid="stage-map" className="pb-2">
      <div className="mb-3 text-center">
        <p className="text-[11px] font-bold tracking-[0.2em] text-[#b0523a]">TODAY QUEST</p>
        <h1 className="text-2xl font-black text-[#4f3a2c]">萌可闯关 · 今日 6 关</h1>
        <p className="mt-1 text-xs text-[#7b5a44]">
          {dateLabel} · 每天换一批新题 · 已连续 {streak} 天
        </p>
      </div>

      <div className="mb-3 flex items-center justify-center gap-4 text-xs font-bold text-[#6b5040]">
        <span data-testid="map-cleared" className="tabular-nums">
          通关 {cleared}/{stages.length}
        </span>
        <span data-testid="map-stars" className="tabular-nums text-[#a35f0f]">
          ⭐ {totalStars}/{stages.length * 3}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {stages.map((stage, i) => {
          const got = stars[i] ?? 0;
          const state =
            got > 0
              ? 'cleared'
              : i === currentIndex
                ? 'current'
                : i < currentIndex
                  ? 'open'
                  : 'locked';
          const locked = state === 'locked';
          return (
            <button
              key={stage.key}
              type="button"
              data-testid={'stage-card-' + stage.key}
              data-state={state}
              disabled={locked}
              onClick={() => onPick(i)}
              className={
                'relative overflow-hidden rounded-3xl border-2 p-3 text-left transition ' +
                (state === 'cleared'
                  ? 'border-[#c9e3d4] bg-[#e9f5ee] shadow-[0_4px_0_#d5e8dc]'
                  : state === 'current'
                    ? 'border-[#f2a66a] bg-white shadow-[0_4px_0_#f4c9a8]'
                    : locked
                      ? 'border-[#ecd6c1] bg-[#fbf3e9] opacity-75'
                      : 'border-[#ecd6c1] bg-white shadow-[0_4px_0_#ecd6c1] hover:border-[#f2a66a]')
              }
            >
              <div
                className={
                  'mb-1.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br text-xl shadow ring-2 ring-white/70 ' +
                  stage.grad +
                  (locked ? ' grayscale' : '')
                }
              >
                {locked ? '🔒' : stage.icon}
              </div>
              <div className="text-[11px] font-bold text-[#6b5040]">第 {i + 1} 关</div>
              <div className="truncate text-sm font-black text-[#4f3a2c]">{stage.name}</div>
              <div className="truncate text-[11px] text-[#7b5a44]">{stage.tip}</div>
              <div
                data-testid={'stage-stars-' + stage.key}
                data-stars={got}
                className="mt-1 text-xs tracking-widest text-[#a35f0f]"
              >
                {Array.from({ length: 3 })
                  .map((_, k) => (k < got ? '★' : '☆'))
                  .join('')}
              </div>
              {state === 'current' && (
                <span className="absolute right-2 top-2 rounded-full bg-[#f2a66a] px-2 py-0.5 text-[10px] font-black text-[#4a2c1c]">
                  继续
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="start-quest"
        onClick={onStart}
        className="mt-4 w-full rounded-full bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] active:scale-[0.99]"
      >
        {cleared === 0 ? '开始闯关 ▶' : '继续闯关 ▶'}
      </button>
      <p className="mt-2 text-center text-[11px] leading-relaxed text-[#6b5040]">
        每关 3 点勇气，答错扣 1 点；勇气用光只是本关重来，不影响打卡。
      </p>
    </div>
  );
}
