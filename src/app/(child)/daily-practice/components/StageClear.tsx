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
      className="rounded-3xl border border-white/10 bg-white/5 p-6 text-center"
    >
      <p className="text-[11px] font-bold tracking-[0.2em] text-amber-300/80">STAGE CLEAR</p>
      <h2 className="mt-1 text-xl font-black text-white">
        {stageIcon} {stageName} 通关！
      </h2>
      <div
        data-testid="stage-clear-stars"
        data-stars={stars}
        className="my-4 text-4xl tracking-widest text-amber-300"
      >
        {Array.from({ length: 3 })
          .map((_, i) => (i < stars ? '★' : '☆'))
          .join('')}
      </div>
      <p className="text-sm text-white/70">
        {perfect
          ? '三题首答全对，太稳了！'
          : stars === 2
            ? '只错了一次，稳住！'
            : '过关啦，下一关再冲三星。'}
      </p>
      <p
        data-testid="stage-clear-score"
        className="mt-2 text-sm font-black tabular-nums text-amber-300"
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
              className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5"
            >
              <span aria-hidden="true" className="text-base">
                {MACHINE_ICON[row.kind]}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-white/80">{row.label}</span>
              <span
                className={
                  'shrink-0 text-[11px] font-black ' +
                  (row.firstOk ? 'text-emerald-300' : 'text-amber-300')
                }
              >
                {row.firstOk ? '一次对' : MACHINE_NAME[row.kind] + ' ' + row.tries + ' 次'}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-white/50">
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
        className="mt-5 w-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 py-3 text-base font-black text-amber-950 shadow-lg shadow-orange-500/30 active:scale-[0.99]"
      >
        {isLast ? '看看今天成绩 🏆' : '下一关 ▶'}
      </button>
    </div>
  );
}
