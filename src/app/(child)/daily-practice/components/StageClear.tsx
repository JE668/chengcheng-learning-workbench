'use client';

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
  onNext,
}: {
  stageName: string;
  stageIcon: string;
  stars: number;
  perfect: boolean;
  stageScore: number;
  isLast: boolean;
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
