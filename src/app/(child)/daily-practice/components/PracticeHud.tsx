'use client';

/**
 * 🎮 每日一练 HUD：电量格 + 分数 + 连击火焰。
 *
 * 电量从「一根进度条」改成「一格一格的电池」——孩子看得见自己还剩几格，
 * 每答一题掉一格、答对回半格，比百分比更有「在玩」的感觉（GA 的资源可视化）。
 * 计分口径见 lib/game-rules/daily-quest.ts：基础 10 分、连击 ≥2 每多一连 +5。
 * 电量用尽只影响奖励，不阻断打卡（打卡协议不变）。
 */
export function PracticeHud({
  battery,
  maxBattery,
  score,
  streak,
}: {
  battery: number;
  maxBattery: number;
  score: number;
  streak: number;
}) {
  const low = battery <= 2;
  const batteryText = battery % 1 === 0 ? String(battery) : battery.toFixed(1);
  const cells = Array.from({ length: Math.max(1, maxBattery) }, (_, i) => {
    const filled = battery >= i + 1;
    const half = !filled && battery > i;
    return { i, filled, half };
  });
  return (
    <div
      data-testid="practice-hud"
      data-battery={battery}
      data-streak={streak}
      className="mb-3 rounded-2xl bg-white/85 shadow px-3 py-2 flex items-center gap-3"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1 mb-1">
          <span className="text-[11px] font-bold text-gray-500">⚡ 电量</span>
          <span
            className={
              'text-[11px] font-black tabular-nums ' + (low ? 'text-red-500' : 'text-gray-600')
            }
          >
            {batteryText}
          </span>
          {low && <span className="text-[11px]">🪫</span>}
        </div>
        <div className="flex items-center gap-[3px]">
          {cells.map((cell) => (
            <span
              key={cell.i}
              data-testid={'battery-cell-' + cell.i}
              data-filled={cell.filled ? '1' : cell.half ? 'half' : '0'}
              className={
                'relative h-4 flex-1 rounded-[3px] overflow-hidden transition-colors ' +
                (low ? 'bg-red-100' : 'bg-amber-100')
              }
            >
              <span
                className={
                  'absolute inset-y-0 left-0 rounded-[3px] transition-all ' +
                  (low ? 'bg-red-400' : 'bg-gradient-to-r from-moko-yellow to-amber-400')
                }
                style={{ width: cell.filled ? '100%' : cell.half ? '50%' : '0%' }}
              />
            </span>
          ))}
        </div>
      </div>
      <div className="text-center px-1">
        <div
          key={score}
          data-testid="practice-score"
          className="text-lg font-black text-violet-900 leading-none tabular-nums animate-[celebratePop_0.35s_ease]"
        >
          {score}
        </div>
        <div className="text-[10px] text-gray-400">分数</div>
      </div>
      {streak >= 2 && (
        <div key={streak} className="text-center px-1 animate-[mokoBounce_0.5s_ease]">
          <div className="text-lg leading-none">🔥</div>
          <div className="text-[10px] font-bold text-orange-500">x{streak}</div>
        </div>
      )}
    </div>
  );
}
