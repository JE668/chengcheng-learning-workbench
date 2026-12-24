'use client';

import Link from 'next/link';

/** 故事页头部：返回入口 + 标题 + 说明 + 捕捉券余额 + 捕捉进度条 */
export function StoryHeader({
  capturedCount,
  total,
  tickets,
}: {
  capturedCount: number;
  total: number;
  tickets: number;
}) {
  return (
    <>
      <div className="flex items-center gap-3 mb-4">
        <Link href="/games" className="text-[#5b4032] font-bold hover:underline">
          ‹ 游戏乐园
        </Link>
      </div>
      <h1 className="page-title mb-2">📜 萌可剧情</h1>
      <p className="text-[#6b5040] mb-2">
        跟着乐美公主的领航故事，一集一集认识并捕捉萌可。已捕捉
        <span className="font-black text-[#b0523a]"> {capturedCount} </span>/ {total} 只。
      </p>
      <p className="text-xs text-[#6b5040] mb-2">
        流程：听故事 → 答对小问题 → 捕捉萌可（第 2 集起还要用 1 张捕捉券）
      </p>
      <div className="mb-3 flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1c9] px-3 py-1 text-sm font-black text-[#8a4a1f]">
          🎟️ 捕捉券 ×{tickets}
        </span>
        {tickets === 0 && (
          <span className="text-xs text-[#6b5040]">
            做「萌可闯关」练习可攒捕捉券，用来解锁下一集
          </span>
        )}
      </div>
      <div className="h-2 rounded-full bg-[#f0e2d3] overflow-hidden mb-6">
        <div
          className="h-full bg-gradient-to-r from-[#f6c56b] to-[#f28f6b] transition-all"
          style={{ width: `${(capturedCount / total) * 100}%` }}
        />
      </div>
    </>
  );
}
