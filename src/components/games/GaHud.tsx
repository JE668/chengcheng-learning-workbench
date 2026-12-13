'use client';

/**
 * 闯关顶部 HUD：电量 / 分数 / 连击 / 可选倒计时。
 *
 * 13 个游戏共用同一套视觉与文案，改一处即可全站生效。
 * 电量语义（GA「每个选择立即影响结果」）：每答耗电、答对回电、
 * 连击 ≥3 回更多 —— 孩子能立刻看见「答对值得」。
 */
export function GaHud({
  battery,
  maxBattery,
  score,
  streak,
  time,
  extra,
}: {
  battery: number;
  maxBattery: number;
  score: number;
  streak: number;
  /** 有值时显示 ⏱️ */
  time?: number;
  /** 右侧额外信息（如「3/10」「已消除 2/6」） */
  extra?: string;
}) {
  const pct = maxBattery > 0 ? Math.max(0, Math.min(100, (battery / maxBattery) * 100)) : 0;
  const low = battery <= 2;
  return (
    <div className="mb-4" data-testid="ga-hud">
      <div className="flex items-center justify-between gap-2 text-sm md:text-base font-bold">
        {typeof time === 'number' && <span className="text-violet-900">⏱️ {time}s</span>}
        <span className="flex items-center gap-1 text-amber-700" data-testid="ga-battery">
          <span>{low ? '🪫' : '⚡'}</span>
          <span className="inline-block w-20 h-2.5 rounded-full bg-gray-200 overflow-hidden align-middle">
            <span
              className={
                'block h-full rounded-full transition-all ' +
                (low ? 'bg-rose-500' : 'bg-emerald-500')
              }
              style={{ width: pct + '%' }}
            />
          </span>
          <span className="tabular-nums">{Math.round(battery * 10) / 10}</span>
        </span>
        <span className="text-rose-600" data-testid="ga-score">
          积分 {score}
          {streak >= 2 ? ' 🔥x' + streak : ''}
        </span>
        {extra && <span className="text-gray-500">{extra}</span>}
      </div>
    </div>
  );
}

export default GaHud;
