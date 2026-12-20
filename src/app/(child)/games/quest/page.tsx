'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMountEffect } from '@/lib/use-mount-effect';
import { games, mokoChars } from '@/lib/moko';
import {
  buildQuest,
  dayKey,
  loadQuestDone,
  nextQuestIndex,
  questBadgeCount,
  questComplete,
  questLink,
  type QuestStage,
} from '@/lib/game-quest';

// 今日三关：一天一条三关路线（语文/数学/科学/英语里轮着抽三科）。
// 路线由日期决定（见 lib/game-quest.ts），所以早上和晚上看到的是同一条。
// 首帧不读 localStorage、不算日期 —— SSR 与客户端首帧必须一致，挂载后再补真值。

const SUBJECT_STYLE: Record<string, string> = {
  语文: 'bg-rose-500/20 text-rose-200 ring-rose-400/30',
  数学: 'bg-sky-500/20 text-sky-200 ring-sky-400/30',
  科学: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/30',
  英语: 'bg-amber-500/20 text-amber-200 ring-amber-400/30',
};

export default function QuestPage() {
  const [day, setDay] = useState('');
  const [plan, setPlan] = useState<QuestStage[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [badges, setBadges] = useState(0);

  // 挂载后读一次：日期与 localStorage 都只有浏览器里才有（useMountEffect 见 lib/use-mount-effect）
  useMountEffect(() => {
    const today = dayKey();
    setDay(today);
    setPlan(buildQuest(today, games));
    setDone(loadQuestDone(today));
    setBadges(questBadgeCount());
  });

  const next = nextQuestIndex(done);
  const finished = day !== '' && questComplete(day);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6" data-testid="quest-page">
      <div className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#191340] p-5 text-white ring-1 ring-white/10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#4a2f86_0%,#241a55_55%,#191340_100%)]" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <Link href="/games" className="text-sm font-bold text-white/60 hover:text-white">
              ← 回乐园
            </Link>
            <span className="text-xs font-bold text-white/50" data-testid="quest-day">
              {day || '今天'}
            </span>
          </div>

          <h1 className="mt-3 font-serif text-3xl font-black tracking-wide text-amber-100">
            🧭 今日三关
          </h1>
          <p className="mt-1 text-sm font-bold text-white/70">
            三科各一关，一关一关接着跑。跑完三关，萌可给你盖一枚徽章。
          </p>
          <p className="mt-2 text-xs font-bold text-amber-200" data-testid="quest-badge">
            🏅 已盖徽章 {badges} 枚
          </p>

          <div className="mt-4 space-y-2.5">
            {plan.map((stage) => {
              const isDone = done.includes(stage.index);
              const isNext = stage.index === next;
              return (
                <Link
                  key={stage.gameId}
                  href={questLink(stage.gameId, day || dayKey(), stage.index)}
                  data-testid={'quest-stage-' + stage.index}
                  data-done={isDone ? 'true' : 'false'}
                  data-next={isNext ? 'true' : 'false'}
                  className={
                    'flex items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition ' +
                    (isDone
                      ? 'bg-emerald-500/15 ring-emerald-400/30'
                      : isNext
                        ? 'bg-white/15 ring-amber-300/50 hover:bg-white/20'
                        : 'bg-white/5 ring-white/10 hover:bg-white/10')
                  }
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30 text-base font-black text-amber-100">
                    {isDone ? '✓' : stage.index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span
                        className={
                          'rounded-full px-2 py-0.5 text-[11px] font-black ring-1 ' +
                          (SUBJECT_STYLE[stage.subject] ??
                            'bg-white/10 text-white/70 ring-white/20')
                        }
                      >
                        {stage.subject}
                      </span>
                      <span className="truncate font-bold">{stage.title}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-white/50">
                      {(mokoChars[stage.mokoKey]?.name ?? '萌可') +
                        ' 守着 · ' +
                        stage.levels +
                        ' 档'}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-black text-amber-200">
                    {isDone ? '再玩' : isNext ? '开始 →' : '排队中'}
                  </span>
                </Link>
              );
            })}
          </div>

          {plan.length === 0 && (
            <p className="mt-4 rounded-2xl bg-white/5 px-4 py-6 text-center text-sm font-bold text-white/60">
              正在安排今天的路线…
            </p>
          )}

          {finished && (
            <div
              className="mt-4 rounded-2xl bg-amber-300/15 px-4 py-3 text-center ring-1 ring-amber-300/30"
              data-testid="quest-done-all"
            >
              <p className="font-black text-amber-100">🎉 今天三关全跑完了！</p>
              <p className="mt-1 text-xs font-bold text-white/60">
                徽章已盖上，明天会换一条新路线。
              </p>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/games"
              className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/80 ring-1 ring-white/15 hover:bg-white/20"
            >
              🎮 去乐园自己挑
            </Link>
            <Link
              href="/daily-practice"
              className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/80 ring-1 ring-white/15 hover:bg-white/20"
            >
              📅 每日一练
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
