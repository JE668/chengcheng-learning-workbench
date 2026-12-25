'use client';

/** 答题导航与最终打卡提交。 */
export function CheckInSubmit({
  index,
  total,
  currentAnswered,
  allAnswered,
  submitting,
  onPrevious,
  onNext,
  onSubmit,
}: {
  index: number;
  total: number;
  currentAnswered: boolean;
  allAnswered: boolean;
  submitting: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSubmit: () => void;
}) {
  const isLast = index >= total - 1;

  return (
    <div className="flex justify-between mt-5">
      <button
        onClick={onPrevious}
        disabled={index === 0}
        className="px-5 py-3 rounded-full bg-white shadow text-[#5b4032] font-bold disabled:opacity-30"
      >
        ‹ 上一题
      </button>
      {!isLast ? (
        <button
          onClick={onNext}
          disabled={!currentAnswered}
          className="px-6 py-3 rounded-full bg-gradient-to-r from-[#f4a6b4] to-[#ee8f8a] text-[#4a2c1c] font-black disabled:opacity-40"
        >
          下一题 ›
        </button>
      ) : (
        <button
          onClick={onSubmit}
          disabled={!allAnswered || submitting}
          className="px-6 py-3 rounded-full bg-gradient-to-r from-[#eeb256] to-[#f6c56b] text-[#4a2c1c] font-black disabled:opacity-40"
        >
          {submitting ? '提交中…' : '✅ 完成今日一练'}
        </button>
      )}
    </div>
  );
}
