'use client';

import Link from 'next/link';
import { FeltCard } from '@/components/design-system';
import type { PracticeSubmitResult } from '@/lib/daily-practice';

/** 一局复盘：本局摘要 + 得分 + 最近五次成绩（GA 结算页理念）。 */
export type PracticeReview = {
  summary: string;
  recent: number[];
  score: number;
};

function GameReview({ review }: { review: PracticeReview }) {
  const best = Math.max(...review.recent, review.score);
  return (
    <div className="mt-4 rounded-2xl bg-[#fffdf8] p-4 text-left ring-1 ring-[#f0dcc8] shadow-[0_3px_0_#ecd6c1]">
      <div className="mb-1 text-sm font-black text-[#5b4032]">🎮 本局复盘</div>
      {review.summary && <div className="text-sm text-[#6b5040]">{review.summary}</div>}
      <div className="mt-1 text-sm font-bold text-[#5b4032]">本局得分：{review.score}</div>
      {review.recent.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#a3826a]">最近五次：</span>
          {review.recent.map((s, i) => (
            <span
              key={i}
              className={
                'rounded-full px-2 py-0.5 text-xs font-bold ' +
                (s >= best ? 'bg-[#ffe3a7] text-[#7a4a00]' : 'bg-[#f5e7d8] text-[#8a6a55]')
              }
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function CompletedResult({
  result,
  review,
}: {
  result: PracticeSubmitResult;
  review: PracticeReview | null;
}) {
  const rewards = result.rewards;
  const today = new Date();
  const dateLabel = `${today.getMonth() + 1}月${today.getDate()}日`;

  return (
    <div className="mx-auto max-w-2xl p-6">
      <FeltCard tone="cream" className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-[#f8b27a] via-[#f2a66a] to-[#ee8f6b] p-6 text-center text-[#4a2c1c]">
          <div className="mb-2 text-5xl">🎓</div>
          <h2 className="text-3xl font-black">今日一练报告卡</h2>
          <p className="mt-1 text-sm opacity-90">{dateLabel} · 全部完成</p>
        </div>
        <div className="p-5">
          <div className="space-y-3">
            {result.subjects.map((subject) => (
              <div key={subject.subject} className="flex items-center gap-3">
                <span className="w-16 text-sm font-bold text-[#5b4032]">{subject.subject}</span>
                <div className="h-5 flex-1 overflow-hidden rounded-full bg-[#f0e2d3]">
                  <div
                    className={
                      'h-full rounded-full transition-all ' +
                      (subject.status === 'passed' || subject.status === 'already'
                        ? 'bg-[#8fcdb4]'
                        : 'bg-[#f6c56b]')
                    }
                    style={{
                      width:
                        ((subject.correct ?? subject.total) / Math.max(1, subject.total)) * 100 +
                        '%',
                    }}
                  />
                </div>
                <span className="w-20 text-right text-sm font-bold text-[#5b4032]">
                  {subject.status === 'passed' || subject.status === 'already'
                    ? '✅ 通过'
                    : `${subject.correct ?? 0}/${subject.total}`}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            {rewards && (
              <>
                <div className="rounded-2xl bg-[#fff3e2] p-3">
                  <div className="text-2xl">☀️</div>
                  <div className="text-sm font-bold text-[#b0523a]">+{rewards.sunlight}</div>
                  <div className="text-[11px] text-[#8a7565]">阳光能量</div>
                </div>
                <div className="rounded-2xl bg-[#fde8e3] p-3">
                  <div className="text-2xl">🧸</div>
                  <div className="text-sm font-bold text-[#b0523a]">+{rewards.mokos.length}</div>
                  <div className="text-[11px] text-[#8a7565]">召唤萌可</div>
                </div>
                <div className="rounded-2xl bg-[#efe6f7] p-3">
                  <div className="text-2xl">🔥</div>
                  <div className="text-sm font-bold text-[#5b4032]">{result.practiceStreak}天</div>
                  <div className="text-[11px] text-[#8a7565]">连续打卡</div>
                </div>
              </>
            )}
          </div>
          {rewards?.mokos && rewards.mokos.length > 0 && (
            <div className="mt-3 rounded-2xl bg-[#fde8e3] p-3 text-center">
              <span className="text-sm text-[#6b5040]">🧸 今日召唤：</span>
              <span className="text-sm font-bold text-[#b0523a]">{rewards.mokos.join('、')}</span>
            </div>
          )}
          {(result.tickets ?? 0) > 0 && (
            <div className="mt-2 rounded-2xl bg-[#e9f5ee] p-3 text-center text-[#2f6b55]">
              <span className="text-sm">
                🎟️ 捕捉券 +{result.tickets}（去「萌可闯关」捉萌可吧！）
              </span>
            </div>
          )}
          {result.milestone && (
            <div className="mt-3 rounded-2xl bg-[#fff0c9] p-4 text-center text-[#7a4a00]">
              <div className="text-2xl font-black">🌟 连续 {result.practiceStreak} 天达成！</div>
              <div className="mt-1 text-sm">
                解锁新萌可「{result.milestone.mokoName}」+ 10 ⭐ 星星币
              </div>
            </div>
          )}
          {review && <GameReview review={review} />}
        </div>
      </FeltCard>
      <div className="mt-5 flex justify-center gap-3">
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
    </div>
  );
}

function PartialResult({
  result,
  review,
  onRetry,
}: {
  result: PracticeSubmitResult;
  review: PracticeReview | null;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <section className="rounded-[2rem] border-2 border-[#f3d9c2] bg-gradient-to-b from-[#fff3e2] via-[#ffe9d2] to-[#ffdcc2] p-8 text-center text-[#5b4032] shadow-[0_18px_40px_-18px_rgba(150,96,66,0.45)]">
        <div className="mb-3 text-6xl">💪</div>
        <h2 className="mb-2 text-3xl font-black">这一科完成啦，继续加油！</h2>
        <p className="text-lg text-[#6b5040]">每做对一科，就解锁一只萌可～把没过的也补上吧！</p>
        <div className="mt-5 space-y-2 rounded-2xl bg-white/70 p-4 text-left ring-1 ring-[#f0dcc8]">
          {result.subjects.map((subject) => (
            <div key={subject.subject} className="flex items-center justify-between">
              <span className="font-bold">{subject.subject}</span>
              <span>
                {subject.status === 'passed' || subject.status === 'already'
                  ? '✅ 已完成'
                  : `❌ ${subject.correct}/${subject.total} 再练一次`}
              </span>
            </div>
          ))}
        </div>
        {result.rewards && (
          <div className="mt-3 space-y-1 rounded-2xl bg-white/70 p-4 text-left ring-1 ring-[#f0dcc8]">
            <div>☀️ 阳光能量 +{result.rewards.sunlight}</div>
            <div>🧸 召唤 {result.rewards.mokos.join('、')}</div>
          </div>
        )}
        {(result.tickets ?? 0) > 0 && (
          <div className="mt-3 space-y-1 rounded-2xl bg-white/70 p-4 text-left ring-1 ring-[#f0dcc8]">
            <div>🎟️ 捕捉券 +{result.tickets}（去「萌可闯关」读故事、捉萌可吧！）</div>
          </div>
        )}
        {review && <GameReview review={review} />}
        <button
          onClick={onRetry}
          className="mt-6 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-8 py-3 font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition hover:scale-105 active:scale-95"
        >
          继续练习没完成的科目
        </button>
        <div className="mt-3">
          <Link href="/home" className="text-sm font-bold text-[#7a5a44] underline">
            先回首页逛逛 ›
          </Link>
        </div>
      </section>
    </div>
  );
}

/** 提交后的三科报告、奖励、本局复盘与继续练习入口。 */
export function PracticeResult({
  result,
  review,
  onRetry,
}: {
  result: PracticeSubmitResult;
  review: PracticeReview | null;
  onRetry: () => void;
}) {
  return result.completed ? (
    <CompletedResult result={result} review={review} />
  ) : (
    <PartialResult result={result} review={review} onRetry={onRetry} />
  );
}
