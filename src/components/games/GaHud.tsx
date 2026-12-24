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
  tone = 'light',
}: {
  battery: number;
  maxBattery: number;
  score: number;
  streak: number;
  /** 有值时显示 ⏱️ */
  time?: number;
  /** 右侧额外信息（如「3/10」「已消除 2/6」） */
  extra?: string;
  /**
   * 底色语境：light = 白卡游戏（默认）；dark = 街机深色舞台。
   * 深色舞台上不能再用 violet-900 / rose-600 这类暗色字，否则读数看不清。
   */
  tone?: 'light' | 'dark';
}) {
  const pct = maxBattery > 0 ? Math.max(0, Math.min(100, (battery / maxBattery) * 100)) : 0;
  const low = battery <= 2;
  const dark = tone === 'dark';
  const cls = {
    time: dark ? 'text-amber-200' : 'text-[#5b4032]',
    battery: dark ? 'text-amber-200' : 'text-[#a35f0f]',
    track: dark ? 'bg-white/25' : 'bg-[#f0e2d3]',
    score: dark ? 'text-white' : 'text-[#b0523a]',
    extra: dark ? 'text-white/70' : 'text-[#6b5040]',
  };
  return (
    <div className="mb-4" data-testid="ga-hud">
      <div className="flex items-center justify-between gap-2 text-sm md:text-base font-bold">
        {typeof time === 'number' && <span className={cls.time}>⏱️ {time}s</span>}
        <span className={'flex items-center gap-1 ' + cls.battery} data-testid="ga-battery">
          <span>{low ? '🪫' : '⚡'}</span>
          <span
            className={
              'inline-block w-20 h-2.5 rounded-full overflow-hidden align-middle ' + cls.track
            }
          >
            <span
              className={
                'block h-full rounded-full transition-all ' +
                (low ? 'bg-[#e98a8a]' : 'bg-[#7fbf9e]')
              }
              style={{ width: pct + '%' }}
            />
          </span>
          <span className="tabular-nums">{Math.round(battery * 10) / 10}</span>
        </span>
        <span className={cls.score} data-testid="ga-score">
          积分 {score}
          {streak >= 2 ? ' 🔥x' + streak : ''}
        </span>
        {extra && <span className={cls.extra}>{extra}</span>}
      </div>
    </div>
  );
}

export default GaHud;
