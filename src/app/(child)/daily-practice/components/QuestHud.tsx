'use client';

import { STAGE_COURAGE, type StagePlan } from '@/lib/game-rules/daily-stage';

/**
 * 🎮 闯关顶部状态条（GA 的 HUD）：关卡名 + 勇气 + 分数 + 连击 + 本关三个题点。
 *
 * 所有数值都由页面状态机算好传进来，本组件纯展示 —— 换皮不会影响规则。
 */
export function QuestHud({
  stage,
  stageIndex,
  stageCount,
  courage,
  maxCourage = STAGE_COURAGE,
  score,
  streak,
  qInStage,
  qTotal,
  pop,
  onQuit,
}: {
  stage: StagePlan;
  stageIndex: number;
  stageCount: number;
  courage: number;
  maxCourage?: number;
  score: number;
  streak: number;
  qInStage: number;
  qTotal: number;
  pop: string | null;
  onQuit: () => void;
}) {
  return (
    <div
      data-testid="quest-hud"
      className="relative mb-3 rounded-3xl border-2 border-[#ecd6c1] bg-white/85 px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onQuit}
          className="shrink-0 rounded-full bg-[#fdf0e2] px-2.5 py-1 text-xs font-bold text-[#6b5040]"
        >
          ‹ 关卡图
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-sm font-black text-[#4f3a2c]">
            <span className="mr-1">{stage.icon}</span>
            {stage.name}
            <span className="ml-1 text-[11px] font-bold text-[#7b5a44]">
              第 {stageIndex + 1}/{stageCount} 关
            </span>
          </div>
          <div className="truncate text-[11px] text-[#7b5a44]">{stage.tip}</div>
        </div>
        <div className="shrink-0 text-right">
          <div data-testid="quest-score" className="text-sm font-black tabular-nums text-[#b0523a]">
            {score} 分
          </div>
          <div className="text-[11px] font-bold text-[#7b5a44]">连击 x{streak}</div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1" aria-label={'勇气 ' + courage + '/' + maxCourage}>
          <span
            data-testid="courage"
            data-count={courage}
            className="text-sm font-black tabular-nums text-[#5b4032]"
          >
            {courage}/{maxCourage}
          </span>
          <span className="flex gap-0.5">
            {Array.from({ length: maxCourage }).map((_, i) => (
              <span
                key={i}
                data-testid={'courage-pip-' + i}
                data-on={i < courage ? '1' : '0'}
                className={
                  'h-2.5 w-4 rounded-full transition ' +
                  (i < courage ? 'bg-[#e98a8a]' : 'bg-[#f0e2d3]')
                }
              />
            ))}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {Array.from({ length: qTotal }).map((_, i) => {
            const state = i < qInStage ? 'done' : i === qInStage ? 'current' : 'todo';
            return (
              <span
                key={i}
                data-testid={'qdot-' + i}
                data-state={state}
                className={
                  'h-2 w-2 rounded-full transition ' +
                  (state === 'done'
                    ? 'bg-[#7fbf9e]'
                    : state === 'current'
                      ? 'bg-[#f2a66a] ring-2 ring-[#f2a66a]/40'
                      : 'bg-[#e7d2bd]')
                }
              />
            );
          })}
          <span className="ml-1 text-[11px] font-bold tabular-nums text-[#7b5a44]">
            {Math.min(qInStage + 1, qTotal)}/{qTotal}
          </span>
        </div>
      </div>

      {pop && (
        <div
          data-testid="score-pop"
          className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 text-lg font-black text-[#b0523a] animate-[celebratePop_0.7s_ease-out]"
        >
          {pop}
        </div>
      )}
    </div>
  );
}
