'use client';

import { useMounted } from '@/lib/use-mounted';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { dateStr } from '@/lib/date';
import { formatBackfillDayLabel } from '@/lib/backfill-date';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { ClayOverlay } from '@/components/design-system';
import { useMountEffect } from '@/lib/use-mount-effect';

interface CalendarDay {
  day: string;
  count: number;
  hasTrouble: boolean;
}

interface CheckinCalendarProps {
  days: CalendarDay[];
}

/**
 * 打卡日历客户端组件：中断日可点击 → 直接申请时光沙漏。
 *
 * 交互逻辑：
 *   - 未断签日（count >= 3）和当天：显示信息，不可交互
 *   - 中断日（count < 3，过去日期）：点击后弹出确认框，确认后调用
 *     POST /api/castle/request-timeglass 带 day 参数发起申请
 *   - 已成功申请过该日期的：不再重复申请
 *
 * ⚠️ 确认弹窗通过 createPortal 渲染到 document.body，避免被外层
 * fade-up 动画的 transform 创建固定定位包含块导致弹窗被裁剪。
 */
export default function CheckinCalendar({ days }: CheckinCalendarProps) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDay, setConfirmDay] = useState<string | null>(null);
  const mounted = useMounted();
  useEscapeToClose(() => setConfirmDay(null), !!confirmDay);

  // ⚠️ 必须用 dateStr()（本地日），不能用 toISOString().slice(0,10)（UTC 日）。
  // 下面 isBrokenDay 用它判断「这天已经过去、却没打满卡」→ 会标红提示补打卡。
  // 东八区每天 UTC 16:00 之后，UTC 日比本地日快一天，于是「今天」会被当成
  // 已经过去的日子而误标为漏打卡。全仓统一走 src/lib/date.ts 的 dateStr()。
  // 挂载后再取「今天」（第四轮 D+E 审查 P3）：渲染期取值会让 SSR（服务器时区）
  // 与设备时区不同的客户端在跨午夜边界判定不一致；首帧用空串表示「尚无今天」，
  // 此时尚未判定任何一天为断签日，与挂载后的差异只在首帧。
  const [today, setToday] = useState('');
  useMountEffect(() => {
    setToday(dateStr());
  });

  // 把 days 按 ISO 周（周一开始）分组
  const weeks: CalendarDay[][] = [];
  let cur: CalendarDay[] = [];
  const first = days[0];
  if (first) {
    const ft = new Date(first.day + 'T00:00:00');
    const firstDow = (ft.getDay() + 6) % 7;
    for (let i = 0; i < firstDow; i++) cur.push({ day: '', count: -1, hasTrouble: false });
  }
  for (const c of days) {
    cur.push(c);
    if (c.day && (new Date(c.day + 'T00:00:00').getDay() + 6) % 7 === 6) {
      weeks.push(cur);
      cur = [];
    }
  }
  if (cur.length) weeks.push(cur);

  const isBrokenDay = (c: CalendarDay) => c.day && c.day < today && c.count >= 0 && c.count < 3;

  async function handleRequest(day: string) {
    if (busy) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/castle/request-timeglass', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day }),
      });
      const j = await r.json();
      setMsg(j.message || '已申请 ✅');
    } catch {
      setMsg('网络错误');
    } finally {
      setBusy(false);
      setConfirmDay(null);
    }
  }

  const weekday = ['一', '二', '三', '四', '五', '六', '日'];
  // 彩虹渐变：连续打卡天数越多，颜色越鲜艳
  // 计算从该天开始的连续打卡天数
  const getStreak = (index: number): number => {
    let streak = 0;
    for (let i = index; i >= 0; i--) {
      const d = days[i];
      if (d && d.count >= 3) streak++;
      else break;
    }
    return streak;
  };

  const dayColor = (count: number, streak?: number) => {
    if (streak && streak >= 7) return 'rainbow-gradient text-white';
    if (count >= 3) return 'bg-[#8fcdb4] text-[#1f4a3a]';
    if (count === 2) return 'bg-[#c9e8d5] text-[#2f5a44]';
    if (count === 1) return 'bg-[#e6f4ea] text-[#2f6b55]';
    return 'bg-[#f3e8dc] text-[#6b5040]';
  };

  // 确认弹窗（通过 Portal 渲染到 body，避免被 transform 包含块裁剪）
  const modalContent =
    confirmDay && mounted && typeof document !== 'undefined'
      ? createPortal(
          <ClayOverlay
            tone="dim"
            level={9999}
            padding="p-4"
            role="dialog"
            aria-modal="true"
            aria-label="申请时光沙漏补打卡"

            onClick={() => setConfirmDay(null)}
          >
            <div
              className="felt-card felt-cream felt-stitched w-full max-w-xs rounded-3xl p-6"
              style={{ animation: 'fadeUp 0.3s ease-out both' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-4">
                <span className="text-4xl">⏳</span>
                <div className="mt-2 text-lg font-black text-[#5b4032]">补打卡？</div>
                <div className="mt-1 text-sm text-[#6b5040]">
                  {formatBackfillDayLabel(confirmDay)} 只打了{' '}
                  {days.find((d) => d.day === confirmDay)?.count}/3 科
                </div>
                <div className="mt-1 text-xs text-[#6b5040]">
                  向爸爸妈妈申请时光沙漏补打卡，审批后自动恢复连续天数
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDay(null)}
                  className="flex-1 rounded-full bg-white/85 py-2.5 text-sm font-bold text-[#5b4032] ring-1 ring-[#ecd6c1] transition active:scale-95"
                >
                  取消
                </button>
                <button
                  onClick={() => handleRequest(confirmDay)}
                  disabled={busy}
                  className="flex-1 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] py-2.5 text-sm font-black text-[#4a2c1c] shadow-[0_3px_0_#b86a4a] transition active:scale-95 disabled:opacity-50"
                >
                  {busy ? '申请中…' : '⏳ 申请'}
                </button>
              </div>
              {msg && (
                <div className="mt-3 text-center text-xs font-bold text-[#b0523a]">{msg}</div>
              )}
            </div>
          </ClayOverlay>,
          document.body
        )
      : null;

  return (
    <div data-testid="checkin-calendar">
      <div className="grid grid-cols-7 gap-1 mb-1.5">
        {weekday.map((w) => (
          <div key={w} className="text-center text-[11px] font-bold text-[#6b5040]">
            {w}
          </div>
        ))}
      </div>
      <div data-testid="checkin-calendar-grid">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1 mb-1">
            {week.map((c, ci) => {
              // 计算该天在 days 数组中的索引，用于计算连续打卡天数
              const dayIdx = days.findIndex((d) => d.day === c.day);
              const streak = dayIdx >= 0 ? getStreak(dayIdx) : 0;
              return c.day === '' ? (
                <div key={ci} className="h-10 rounded-xl bg-transparent" />
              ) : isBrokenDay(c) ? (
                // 断签日是可点的 —— 必须是 <button> 而不是 <div onClick>：
                // div 不进 Tab 序列、读屏不念「按钮」、空格/回车也不触发。
                // 孩子端本来就用平板键盘/外接键盘，这条路径原来完全走不通。
                <button
                  key={ci}
                  type="button"
                  title={`「${formatBackfillDayLabel(c.day)}」只打了 ${c.count}/3 科，点一下申请时光沙漏补打卡`}
                  aria-label={`${formatBackfillDayLabel(c.day)} 只打了 ${c.count}/3 科，申请时光沙漏补打卡`}
                  onClick={() => setConfirmDay(c.day)}
                  className={
                    'h-10 rounded-xl flex flex-col items-center justify-center relative text-xs font-bold transition cursor-pointer border-2 border-dashed border-[#c9a27e] hover:border-[#a1612f] hover:scale-105 ' +
                    dayColor(c.count, streak)
                  }
                >
                  <span>{new Date(c.day + 'T00:00:00').getDate()}</span>
                  <span className="text-[9px] mt-0.5 opacity-90" aria-hidden="true">
                    ⏳
                  </span>
                </button>
              ) : (
                <div
                  key={ci}
                  title={`${formatBackfillDayLabel(c.day)} · 打卡 ${c.count}/3 科 · 连续 ${streak} 天${c.hasTrouble ? ' · 有捣蛋萌可' : ''}`}
                  className={
                    'h-10 rounded-xl flex flex-col items-center justify-center relative text-xs font-bold transition ' +
                    dayColor(c.count, streak)
                  }
                >
                  {new Date(c.day + 'T00:00:00').getDate()}
                  {c.hasTrouble && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border border-white" />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#6b5040]">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-[#8fcdb4]" /> 三科全勤
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-[#c9e8d5]" /> 两科
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-[#e6f4ea] ring-1 ring-[#c9e2d3]" /> 单科
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-[#f3e8dc]" /> 未打卡
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded border-2 border-dashed border-[#c9a27e] bg-[#f3e8dc]" />{' '}
          中断（可点补打卡）
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> 捣蛋萌可
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded rainbow-gradient inline-block" /> 7 天彩虹 🌈
        </span>
      </div>
      {modalContent}
    </div>
  );
}
