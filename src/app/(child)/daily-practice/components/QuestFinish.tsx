'use client';

import type { PracticeSubmitResult } from '@/lib/daily-practice';
import type { StagePlan } from '@/lib/game-rules/daily-stage';
import {
  MACHINE_ICON,
  MACHINE_NAME,
  machineStats,
  type MachineReview,
} from './machines/machine-meta';

/**
 * 🏆 整局结算：六关星星 + 分数 + 复盘 + 最近五次 + 打卡奖励。
 *
 * GA 的「一局留痕」：孩子看到的分数来自**服务端重放**（payload.quest），
 * 复盘列出每关成绩，最近五次成绩让 TA 知道自己在变好还是变差。
 */
export function QuestFinish({
  result,
  stages,
  stars,
  score,
  summary,
  recent,
  machines = [],
  onRetry,
  onHome,
}: {
  result: PracticeSubmitResult;
  stages: StagePlan[];
  stars: number[];
  score: number;
  summary: string;
  recent: number[];
  /** 本局每道题的机关操作记录，用来算「机关熟练度」 */
  machines?: MachineReview[];
  onRetry: () => void;
  onHome: () => void;
}) {
  const totalStars = stars.reduce((a, b) => a + b, 0);
  const machineRows = machineStats(machines);
  const failed = result.subjects.filter((s) => s.status === 'failed');
  return (
    <div data-testid="quest-finish" className="space-y-3 pb-4">
      <div className="rounded-3xl border border-white/10 bg-white/5 p-5 text-center">
        <p className="text-[11px] font-bold tracking-[0.2em] text-amber-300/80">QUEST COMPLETE</p>
        <h2 className="mt-1 text-2xl font-black text-white">
          {result.completed ? '今天的六关全部通过！' : '这一局先到这里'}
        </h2>
        <div
          data-testid="finish-stars"
          data-stars={totalStars}
          className="my-2 text-3xl tracking-widest text-amber-300"
        >
          {Array.from({ length: stages.length * 3 })
            .map((_, i) => (i < totalStars ? '★' : '☆'))
            .join('')}
        </div>
        <p data-testid="finish-score" className="text-lg font-black tabular-nums text-white">
          {score} 分
        </p>
        {recent.length > 0 && (
          <p data-testid="finish-recent" className="mt-1 text-xs tabular-nums text-white/50">
            最近五次：{recent.join(' · ')}
          </p>
        )}
      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
        <p className="mb-2 text-xs font-black text-white/60">本局复盘</p>
        <p data-testid="finish-summary" className="text-sm leading-relaxed text-white/80">
          {summary}
        </p>
        <div className="mt-3 space-y-1.5">
          {stages.map((stage, i) => {
            const got = stars[i] ?? 0;
            return (
              <div
                key={stage.key}
                data-testid={'finish-stage-' + stage.key}
                className="flex items-center justify-between text-xs"
              >
                <span className="text-white/70">
                  {stage.icon} {stage.name}
                </span>
                <span className="tabular-nums tracking-widest text-amber-300">
                  {Array.from({ length: 3 })
                    .map((_, k) => (k < got ? '★' : '☆'))
                    .join('')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {machineRows.length > 0 && (
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="mb-2 text-xs font-black text-white/60">机关熟练度</p>
          <div data-testid="finish-machines" className="grid grid-cols-2 gap-2">
            {machineRows.map((row) => (
              <div
                key={row.kind}
                data-testid={'machine-stat-' + row.kind}
                data-first-ok={row.firstOk}
                data-total={row.total}
                className="rounded-xl bg-white/5 px-2.5 py-2"
              >
                <div className="flex items-center gap-1.5 text-sm font-black text-white">
                  <span aria-hidden="true">{MACHINE_ICON[row.kind]}</span>
                  {MACHINE_NAME[row.kind]}
                </div>
                <div className="mt-0.5 text-[11px] text-white/60">
                  一次答对 {row.firstOk}/{row.total} · 平均 {row.avgTries.toFixed(1)} 次
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-white/50">
            哪个机关「一次答对」最少，明天可以专门练这一类。
          </p>
        </div>
      )}

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
        <p className="mb-2 text-xs font-black text-white/60">三科打卡</p>
        <div className="space-y-1.5">
          {result.subjects.map((subject) => (
            <div key={subject.subject} className="flex items-center justify-between text-sm">
              <span className="text-white/80">{subject.subject}</span>
              <span className="tabular-nums text-white/60">
                {subject.correct}/{subject.total}
                <span className="ml-2 font-bold">
                  {subject.status === 'passed'
                    ? '✅ 通过'
                    : subject.status === 'already'
                      ? '✅ 已完成'
                      : '❌ 还差一点'}
                </span>
              </span>
            </div>
          ))}
        </div>
        {(result.rewards?.sunlight || result.rewards?.mokos?.length || result.tickets) && (
          <p data-testid="finish-rewards" className="mt-2 text-xs text-amber-300">
            {result.rewards?.mokos?.length ? '遇见 ' + result.rewards.mokos.join('、') + '；' : ''}
            {result.rewards?.sunlight ? '+' + result.rewards.sunlight + ' 阳光；' : ''}
            {result.tickets ? '+' + result.tickets + ' 张捕捉券' : ''}
          </p>
        )}
      </div>

      {failed.length > 0 ? (
        <button
          type="button"
          data-testid="finish-retry"
          onClick={onRetry}
          className="w-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 py-3 text-base font-black text-amber-950"
        >
          再闯一次没拿星的关
        </button>
      ) : (
        <p
          data-testid="finish-done"
          className="rounded-2xl bg-emerald-500/10 py-2 text-center text-xs font-bold text-emerald-300"
        >
          今天的三科都打卡成功，明天 0 点换新题。
        </p>
      )}
      <button
        type="button"
        data-testid="finish-home"
        onClick={onHome}
        className="w-full rounded-full bg-white/10 py-2.5 text-sm font-bold text-white/80"
      >
        回到萌可乐园
      </button>
    </div>
  );
}
