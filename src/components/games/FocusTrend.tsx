'use client';

// 📈 练习局小折线：同一类题型最近 5 次的正确率。
// 纯展示组件：数据由 GameShell 从 game-focus-log 读出来传进来。

import type { FocusRun } from '@/lib/game-focus-log';

const W = 264;
const H = 76;
const PAD_X = 22;
const TOP = 12;
const BOTTOM = 54;

function pctOf(r: FocusRun): number {
  return Math.round((r.correct / Math.max(1, r.total)) * 100);
}

export default function FocusTrend({
  runs,
  tag = '',
  className = '',
}: {
  runs: FocusRun[];
  tag?: string;
  className?: string;
}) {
  if (runs.length === 0) return null;
  const n = runs.length;
  const x = (i: number) => (n === 1 ? W / 2 : PAD_X + (i * (W - PAD_X * 2)) / (n - 1));
  const y = (p: number) => BOTTOM - (Math.max(0, Math.min(100, p)) / 100) * (BOTTOM - TOP);
  const pts = runs.map((r, i) => x(i) + ',' + y(pctOf(r))).join(' ');
  const last = pctOf(runs[n - 1]);
  const first = pctOf(runs[0]);
  const delta = n >= 2 ? last - first : null;
  const summary =
    '这一类最近 ' + n + ' 次正确率折线：' + runs.map((r) => r.correct + '/' + r.total).join(' → ');

  return (
    <div
      data-testid="focus-trend"
      data-count={n}
      data-last={last}
      data-tag={tag}
      className={'rounded-2xl bg-white px-3 py-2.5 text-left ring-1 ring-violet-100 ' + className}
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
        <p className="text-xs font-black text-[#3d1d5c]">{'📈 这一类最近 ' + n + ' 次的正确率'}</p>
        <p className="text-[11px] font-bold text-gray-500" data-testid="focus-trend-last">
          {'最近一次 ' + last + '%'}
          {delta !== null ? '（较最早 ' + (delta > 0 ? '+' : '') + delta + '%）' : ''}
        </p>
      </div>
      <svg
        viewBox={'0 0 ' + W + ' ' + H}
        className="h-[76px] w-full"
        role="img"
        aria-label={summary}
      >
        <line x1={PAD_X} y1={BOTTOM} x2={W - PAD_X} y2={BOTTOM} stroke="#ede9fe" strokeWidth="1" />
        <line
          x1={PAD_X}
          y1={y(50)}
          x2={W - PAD_X}
          y2={y(50)}
          stroke="#ede9fe"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        {n >= 2 && (
          <polyline
            data-testid="focus-trend-line"
            points={pts}
            fill="none"
            stroke="#8b5cf6"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {runs.map((r, i) => {
          const p = pctOf(r);
          const isLast = i === n - 1;
          return (
            <g key={i}>
              <circle
                cx={x(i)}
                cy={y(p)}
                r={isLast ? 4.5 : 3.5}
                fill={isLast ? '#8b5cf6' : '#ffffff'}
                stroke="#8b5cf6"
                strokeWidth="2.5"
                data-testid={'focus-trend-dot-' + i}
                data-pct={p}
              />
              <text
                x={x(i)}
                y={H - 6}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill={isLast ? '#3d1d5c' : '#6b7280'}
              >
                {r.correct + '/' + r.total}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
