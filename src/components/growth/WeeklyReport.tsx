'use client';

// 📅 成长册顶部的「这周正确率周报」：最近 7 天的局数 / 答对题数 / 正确率，
// 对比前 7 天；下面按学科排一条正确率，再点出进步最大和最该回头看的游戏。
// 数据来自 cc:gaRunLog:v1（每局结算由 useGaRun 落一条），挂载后才读。

import { useState } from 'react';
import { useMountEffect } from '@/lib/use-mount-effect';
import { weeklyReport, WEEK_DAYS, type WeeklyReport as Report } from '@/lib/game-weekly';

function deltaText(report: Report): string {
  if (report.delta === null) return '这是第一份周报，下周就能比一比较了';
  if (report.delta > 0) return '比前 ' + WEEK_DAYS + ' 天高 ' + report.delta + '%';
  if (report.delta < 0) return '比前 ' + WEEK_DAYS + ' 天低 ' + -report.delta + '%';
  return '和前 ' + WEEK_DAYS + ' 天持平';
}

export default function WeeklyReport({
  titleOf,
  subjectOf,
}: {
  titleOf?: (id: string) => string;
  subjectOf?: (id: string) => string | undefined;
}) {
  const [report, setReport] = useState<Report | null>(null);

  useMountEffect(() => {
    setReport(weeklyReport(Date.now(), subjectOf));
  });

  if (!report) return null;

  if (report.runs === 0) {
    return (
      <section
        className="mb-4 rounded-3xl bg-white/90 p-4 shadow-sm"
        data-testid="weekly-report"
        data-runs="0"
      >
        <p className="text-sm font-black text-[#3d1d5c]">📅 这周正确率周报</p>
        <p className="mt-1 text-xs font-bold text-gray-500" data-testid="weekly-report-empty">
          这周还没攒下闯关记录。去玩一局，回来就有周报了。
        </p>
      </section>
    );
  }

  const acc = report.accuracy ?? 0;
  const up = report.delta !== null && report.delta > 0;
  const down = report.delta !== null && report.delta < 0;
  return (
    <section
      className="mb-4 rounded-3xl bg-white/90 p-4 shadow-sm"
      data-testid="weekly-report"
      data-runs={report.runs}
      data-acc={acc}
      data-delta={report.delta === null ? '' : report.delta}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-black text-[#3d1d5c]">📅 这周正确率周报</p>
        <p className="text-[11px] font-bold text-gray-500">
          最近 {WEEK_DAYS} 天 · 练了 <b className="text-[#3d1d5c]">{report.days}</b> 天
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-[#fdf7ff] px-2 py-2 text-center">
          <p className="text-[10px] font-bold text-gray-500">这周闯关</p>
          <p
            className="mt-0.5 text-lg font-black text-[#3d1d5c] tabular-nums"
            data-testid="weekly-report-runs"
          >
            {report.runs}
            <span className="text-[11px] font-bold text-gray-400"> 局</span>
          </p>
        </div>
        <div className="rounded-2xl bg-[#fdf7ff] px-2 py-2 text-center">
          <p className="text-[10px] font-bold text-gray-500">答对题数</p>
          <p
            className="mt-0.5 text-lg font-black text-[#3d1d5c] tabular-nums"
            data-testid="weekly-report-correct"
          >
            {report.correct}
            <span className="text-[11px] font-bold text-gray-400">/{report.total}</span>
          </p>
        </div>
        <div className="rounded-2xl bg-[#fdf7ff] px-2 py-2 text-center">
          <p className="text-[10px] font-bold text-gray-500">正确率</p>
          <p
            className="mt-0.5 text-lg font-black text-[#3d1d5c] tabular-nums"
            data-testid="weekly-report-acc"
          >
            {acc}%
          </p>
        </div>
      </div>

      <p
        className={
          'mt-2 text-center text-[11px] font-black ' +
          (up ? 'text-emerald-600' : down ? 'text-rose-500' : 'text-gray-500')
        }
        data-testid="weekly-report-delta"
        data-delta={report.delta === null ? '' : report.delta}
      >
        {report.delta !== null && report.delta !== 0 ? (up ? '📈 ' : '📉 ') : '· '}
        {deltaText(report)}
      </p>

      {report.subjects.length > 0 ? (
        <ul className="mt-3 space-y-1.5" data-testid="weekly-report-subjects">
          {report.subjects.map((s, i) => (
            <li
              key={s.name}
              data-testid={'weekly-report-subject-' + i}
              data-subject={s.name}
              data-acc={s.accuracy ?? ''}
              data-runs={s.runs}
              className="flex items-center gap-2 text-[11px] font-bold text-gray-600"
            >
              <span className="w-8 shrink-0 font-black text-[#3d1d5c]">{s.name}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f1ebf7]">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400"
                  style={{ width: (s.accuracy ?? 0) + '%' }}
                />
              </span>
              <span className="w-9 shrink-0 text-right tabular-nums">{s.accuracy ?? 0}%</span>
              <span className="w-10 shrink-0 text-right text-[10px] text-gray-400">
                {s.runs} 局
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {report.bestGame || report.weakestGame ? (
        <div className="mt-3 space-y-1 border-t border-rose-100 pt-2.5 text-[11px] font-bold text-gray-600">
          {report.bestGame ? (
            <p data-testid="weekly-report-best" data-game={report.bestGame.gameId}>
              📈 进步最大：
              <b className="text-[#3d1d5c]">
                {titleOf ? titleOf(report.bestGame.gameId) : report.bestGame.gameId}
              </b>
              {' 正确率 ' + report.bestGame.accuracy + '%（+' + report.bestGame.delta + '%）'}
            </p>
          ) : null}
          {report.weakestGame ? (
            <p data-testid="weekly-report-weak" data-game={report.weakestGame.gameId}>
              🎯 这周最该回头看：
              <b className="text-[#3d1d5c]">
                {titleOf ? titleOf(report.weakestGame.gameId) : report.weakestGame.gameId}
              </b>
              {' 正确率 ' + report.weakestGame.accuracy + '%'}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
