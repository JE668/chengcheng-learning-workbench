'use client';

import { FeltCard } from '@/components/design-system';

/** 城堡页面骨架屏（state 未加载时模拟布局） */
export function CastleSkeleton() {
  return (
    <div className="max-w-4xl mx-auto fade-up">
      <div className="flex items-center justify-between mb-4">
        <div className="h-8 w-40 rounded-2xl bg-[#ecd6c1] animate-pulse" />
        <div className="h-6 w-32 rounded-2xl bg-[#f0e2d3] animate-pulse" />
      </div>
      <div className="mb-4 h-20 rounded-2xl border-2 border-[#f3ddd0] bg-[#fdf3e7] animate-pulse" />
      <FeltCard tone="sand" className="mb-4 animate-pulse">
        <div className="h-4 w-32 rounded-full bg-[#ecd6c1] mb-4" />
        <div className="h-16 rounded-2xl bg-[#fdf3e7] border-2 border-[#ecd6c1] mb-3" />
        <div className="h-10 rounded-2xl" />
      </FeltCard>
      <div className="flex gap-2 mb-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-10 w-20 rounded-full bg-[#f0e2d3] animate-pulse" />
        ))}
      </div>
      <FeltCard className="animate-pulse">
        <div className="flex gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="w-28 text-center">
              <div className="w-24 h-24 mx-auto rounded-full bg-[#f0e2d3] mb-2" />
              <div className="h-4 w-16 mx-auto" />
            </div>
          ))}
        </div>
      </FeltCard>
      <p className="text-center text-[#8a7565] text-sm mt-4 font-bold flex items-center justify-center gap-2">
        <span className="moko-loader">
          <span></span>
          <span></span>
          <span></span>
        </span>
        萌可城堡加载中…
      </p>
    </div>
  );
}

/** 🔔 惩罚通报：登录后首次加载时展示 */
export function PenaltyAlert({ alert, onClose }: { alert: string; onClose: () => void }) {
  return (
    <div className="mb-4 rounded-2xl border-2 border-[#f3c9b8] bg-[#fdece4] p-4 shadow-[0_4px_0_#efd4c4] animate-bounce-in">
      <div className="flex items-start gap-3">
        <span className="text-2xl">⚠️</span>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-[#9a4034] text-sm">城堡出事了！</div>
          <div className="text-sm text-[#7a2f2a] mt-1">{alert}</div>
          <div className="text-xs text-[#6b5040] mt-2">
            完成「今日一练」或使用道具可恢复城堡安宁 ✨
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-[#b0523a] hover:text-[#9a4034] text-lg leading-none"
          title="关闭"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
