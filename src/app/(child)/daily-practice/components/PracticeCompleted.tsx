'use client';

import Link from 'next/link';
import { GuideModal } from '@/components/GuideModal';
import type { PracticeDayRecord } from '@/lib/daily-practice';

/** 今日练习已经完成时的总结，以及可用时光沙漏再加练一次的入口。 */
export function PracticeCompleted({
  data,
  hasTimeGlass,
  onUseTimeGlass,
}: {
  data: PracticeDayRecord;
  hasTimeGlass: boolean;
  onUseTimeGlass: () => void | Promise<void>;
}) {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <section className="rounded-[2rem] border-2 border-[#f3d9c2] bg-gradient-to-b from-[#fff3e2] via-[#ffe9d2] to-[#ffdcc2] p-8 text-center text-[#5b4032] shadow-[0_18px_40px_-18px_rgba(150,96,66,0.45)]">
        <div className="mb-3 text-6xl">🌟</div>
        <h2 className="mb-2 text-3xl font-black">今天的一练完成啦！</h2>
        <p className="text-lg text-[#6b5040]">三科打卡已自动完成，萌可们超开心～</p>
        <p className="mt-4 text-sm text-[#6b5040]">
          已连续完成 <b className="text-xl text-[#b0523a]">{data.practiceStreak}</b> 天 · 再坚持{' '}
          <b className="text-[#b0523a]">{data.nextMilestone}</b> 天解锁新萌可 🧸
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/home"
            className="rounded-full border-2 border-[#f3c9b8] bg-white px-6 py-3 font-black text-[#b0523a] shadow-[0_3px_0_#ecd6c1]"
          >
            返回首页
          </Link>
          <Link
            href="/castle"
            className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-3 font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48]"
          >
            去看城堡
          </Link>
        </div>
      </section>
      {hasTimeGlass && (
        <div className="mt-4 rounded-2xl border-2 border-[#f0dcc8] bg-[#fffdf8] p-4 text-center shadow-[0_4px_0_#ecd6c1]">
          <div className="mb-2 text-4xl">⏳</div>
          <p className="mb-3 text-sm text-[#6b5040]">
            你有时光沙漏！可以用它再做一次今天的每日一练（不影响已得的奖励）
          </p>
          <button
            onClick={() => void onUseTimeGlass()}
            className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-2.5 text-sm font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] transition active:scale-95"
          >
            ⏳ 使用时光沙漏再做一次
          </button>
        </div>
      )}
      <div className="mt-4 text-center">
        <GuideModal
          trigger={
            <span className="inline-block cursor-pointer rounded-full bg-white px-4 py-2 font-bold text-[#5b4032] shadow-[0_2px_0_#ecd6c1] ring-1 ring-[#f0dcc8]">
              📖 查看攻略说明
            </span>
          }
        />
      </div>
    </div>
  );
}
