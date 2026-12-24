'use client';

import { MACHINE_ICON, MACHINE_NAME, type MachineReview } from './machines/machine-meta';

/**
 * 🏁 一关结算：星星、本关得分、下一关按钮。
 *
 * 关卡是「一次一关」的节奏，所以结算必须停下来 —— 孩子看到自己拿了几颗星，
 * 再决定进下一关，而不是一路刷题刷到忘记自己在闯关。
 */
export function StageClear({
  stageName,
  stageIcon,
  stars,
  perfect,
  stageScore,
  isLast,
  review = [],
  onNext,
}: {
  stageName: string;
  stageIcon: string;
  stars: number;
  perfect: boolean;
  stageScore: number;
  isLast: boolean;
  /** 本关逐题复盘：用了哪个机关、点了几次、第一次是否答对 */
  review?: MachineReview[];
  onNext: () => void;
}) {
  return (
    <div
      data-testid="stage-clear"
      className="rounded-3xl border-2 border-[#ecd6c1] bg-white/85 p-6 text-center"
    >
      <p className="text-[11px] font-bold tracking-[0.2em] text-[#b0523a]">STAGE CLEAR</p>
      <h2 className="mt-1 text-xl font-black text-[#4f3a2c]">
        {stageIcon} {stageName} 通关！
      </h2>
      <div
        data-testid="stage-clear-stars"
        data-stars={stars}
        className="my-4 text-4xl tracking-widest text-[#a35f0f]"
      >
        {Array.from({ length: 3 })
          .map((_, i) => (i < stars ? '★' : '☆'))
          .join('')}
      </div>
      <p className="text-sm text-[#6b5040]">
        {perfect
          ? '三题首答全对，太稳了！'
          : stars === 2
            ? '只错了一次，稳住！'
            : '过关啦，下一关再冲三星。'}
      </p>
      <p
        data-testid="stage-clear-score"
        className="mt-2 text-sm font-black tabular-nums text-[#a35f0f]"
      >
        本关得分 +{stageScore}
      </p>

      {review.length > 0 && (
        <ul data-testid="stage-review" className="mt-4 space-y-1.5 text-left">
          {review.map((row, i) => (
            <li
              key={i}
              data-testid={'review-row-' + i}
              data-kind={row.kind}
              data-first-ok={row.firstOk ? '1' : '0'}
              data-tries={row.tries}
              className="flex items-center gap-2 rounded-xl bg-[#fdf3e7] px-2.5 py-1.5"
            >
              <span aria-hidden="true" className="text-base">
                {MACHINE_ICON[row.kind]}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-[#4f3a2c]">{row.label}</span>
              <span
                className={
                  'shrink-0 text-[11px] font-black ' +
                  (row.firstOk ? 'text-[#2f7a62]' : 'text-[#a35f0f]')
                }
              >
                {row.firstOk ? '一次对' : MACHINE_NAME[row.kind] + ' ' + row.tries + ' 次'}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-[#7b5a44]">
                {(row.ms / 1000).toFixed(1)}s
              </span>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        data-testid="stage-next"
        onClick={onNext}
        className="mt-5 w-full rounded-full bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] active:scale-[0.99]"
      >
        {isLast ? '看看今天成绩 🏆' : '下一关 ▶'}
      </button>
    </div>
  );
}
