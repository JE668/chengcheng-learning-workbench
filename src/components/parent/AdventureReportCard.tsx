/**
 * 家长看板的「冒险地图进度」卡。
 *
 * 纯展示组件：不取数、不用 hooks、不读时钟 —— 数据由 RSC 算好塞进来，
 * 测试里直接构造 AdventureReport 断言，避免在测试里搭一整座数据库。
 *
 * 为什么给家长看这个：5 个主题区、32 个关卡、5 枚展示奖励，是孩子端唯一
 * 「有路径感」的结构。家长想知道「还差多少能全部打通」「这枚勋章领了没」，
 * 原来只能问孩子；现在看板上直接有。
 */
import type { AdventureReport } from '@/lib/adventure-report';

const STAR_ON = '★';
const STAR_OFF = '☆';

/** 一区最多 5 关，满星 15 颗，按「每 3 颗一星」压成 0-3 星，避免一行挤满星星。 */
function layerStars(stars: number): number {
  const n = Math.trunc(Number(stars) || 0);
  return Math.max(0, Math.min(3, Math.round(n / 3)));
}

function LayerRow({ row }: { row: AdventureReport['layers'][number] }) {
  const pct = row.total > 0 ? Math.round((row.cleared / row.total) * 100) : 0;
  const rewardText = row.claimed
    ? '已领「' + row.rewardTitle + '」'
    : row.remaining === 0
      ? '「' + row.rewardTitle + '」可领'
      : '再通关 ' + row.remaining + ' 关领「' + row.rewardTitle + '」';
  const on = layerStars(row.stars);

  return (
    <li
      data-testid={'adv-layer-' + row.index}
      data-unlocked={row.unlocked ? '1' : '0'}
      data-claimed={row.claimed ? '1' : '0'}
      className="rounded-2xl bg-[#fdf3e7] px-3 py-2"
    >
      <div className="flex items-center gap-2">
        <span className="w-5 shrink-0 text-center text-sm">{row.index}</span>
        <span className="min-w-0 flex-1 truncate font-bold text-[#5b4032]">
          {row.title}
          {row.unlocked ? '' : ' 🔒'}
        </span>
        <span className="shrink-0 text-xs text-[#6b5040]">
          {row.cleared}/{row.total} 关
        </span>
        <span className="shrink-0 text-sm text-moko-gold">
          {STAR_ON.repeat(on)}
          {STAR_OFF.repeat(3 - on)}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white">
        <div
          className="h-full rounded-full bg-gradient-to-r from-moko-purple to-moko-pink"
          style={{ width: pct + '%' }}
        />
      </div>
      <div className="mt-1 text-[11px] text-amber-700">
        {row.rewardEmoji} {rewardText}
      </div>
    </li>
  );
}

export default function AdventureReportCard({ report }: { report: AdventureReport }) {
  const { layers, cleared, total, stars, maxStars, prosperity, claimedRewards, totalRewards } =
    report;
  const percent = total > 0 ? Math.round((cleared / total) * 100) : 0;

  return (
    <section
      className="rounded-3xl p-5 bg-white shadow-lg border-2 border-moko-purple/20 mb-4"
      data-testid="adventure-report"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#5b4032]">🗺️ 冒险地图进度</span>
        <span className="rounded-full bg-[#f3ecfa] px-3 py-1 text-xs font-bold text-[#5b4032]">
          已通关 {cleared}/{total}
        </span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-moko-rose/10 py-2">
          <div className="text-xl font-black text-[#5b4032]" data-testid="adv-cleared">
            {cleared}
          </div>
          <div className="text-[11px] text-[#6b5040]">已通关关卡</div>
        </div>
        <div className="rounded-2xl bg-amber-50 py-2">
          <div className="text-xl font-black text-[#5b4032]" data-testid="adv-stars">
            {stars}
          </div>
          <div className="text-[11px] text-[#6b5040]">累计星星 / {maxStars}</div>
        </div>
        <div className="rounded-2xl bg-[#f3ecfa] py-2">
          <div className="text-xl font-black text-[#5b4032]" data-testid="adv-rewards">
            {claimedRewards}/{totalRewards}
          </div>
          <div className="text-[11px] text-[#6b5040]">层奖励已领</div>
        </div>
      </div>

      <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-[#f6e7d6]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-moko-purple to-moko-pink"
          style={{ width: percent + '%' }}
        />
      </div>

      <ul className="mt-3 space-y-2">
        {layers.map((row) => (
          <LayerRow key={row.id} row={row} />
        ))}
      </ul>

      <p className="mt-3 text-xs text-[#6b5040]">
        城堡繁荣度 <span className="font-bold text-[#5b4032]">{prosperity}</span>
        {report.nextTitle ? ' · 下一个：' + report.nextTitle : ' · 全部通关 🎉'}
      </p>
    </section>
  );
}
