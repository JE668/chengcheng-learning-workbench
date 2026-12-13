'use client';

/**
 * 🎮 每日一练 HUD：电池 + 分数 + 连击火焰。
 * 电池口径与「计算挑战」一致：每首答一题 -1，答对 +0.5，连击 ≥3 再 +0.5。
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
  const pct = Math.max(0, Math.min(100, (battery / Math.max(1, maxBattery)) * 100));
  const low = battery <= 2;
  const batteryText = battery % 1 === 0 ? String(battery) : battery.toFixed(1);
  return (
    <div
      data-testid="practice-hud"
      className="mb-3 rounded-2xl bg-white/80 shadow px-4 py-2 flex items-center gap-3"
    >
      <div className="flex-1 min-w-0">
        <div className="flex justify-between text-xs font-bold mb-0.5">
          <span className="text-gray-500">⚡ 电量</span>
          <span>
            <span className={low ? 'text-red-500' : 'text-gray-500'}>{batteryText}</span>
            <span className="text-gray-300">/{maxBattery}</span>
            {low && <span className="text-red-400"> 🪫</span>}
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className={
              'h-full rounded-full transition-all ' +
              (low ? 'bg-red-400' : 'bg-gradient-to-r from-moko-yellow to-amber-400')
            }
            style={{ width: pct + '%' }}
          />
        </div>
      </div>
      <div className="text-center px-1">
        <div
          data-testid="practice-score"
          className="text-lg font-black text-violet-900 leading-none"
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
