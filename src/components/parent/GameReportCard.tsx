/**
 * 家长看板的「游戏乐园战绩」卡。
 *
 * 纯展示组件：不取数、不读时钟、不用 hooks，方便直接在 RSC 里渲染，
 * 也方便单元测试把构造好的 GameReport 塞进来断言。
 *
 * 为什么家长要看这个：孩子端的 32 个游戏此前在家长侧完全不可见 ——
 * 玩了什么、玩了多久、卡在哪个游戏，家长只能口头问。数据其实一直在
 * game_runs 台账里（服务端判分后落库），这里只是把它翻译成家长能读的话。
 */
import type { GameReport, GameReportRow } from '@/lib/game-report';
import { GAME_REPORT_WINDOW_DAYS } from '@/lib/game-report';
import { games } from '@/lib/moko';

/** 0-3 星的固定字形，不用 emoji 拼串避免各端渲染宽度不一 */
const STAR_ON = '★';
const STAR_OFF = '☆';

function Stars({ n }: { n: number }) {
  const on = Math.max(0, Math.min(3, Math.trunc(n)));
  return (
    <span className="text-moko-gold tracking-tight" aria-label={`${on} 星`}>
      {STAR_ON.repeat(on)}
      {STAR_OFF.repeat(3 - on)}
    </span>
  );
}

/** 'YYYY-MM-DD' → 'M月D日'，家长读日期比读 ISO 串顺 */
function shortDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return `${Number(m[2])}月${Number(m[3])}日`;
}

/** 涨跌箭头：家长扫一眼就知道这个游戏最近在进步还是在掉 */
function trendText(row: GameReportRow): string {
  const { trend } = row;
  if (trend.direction === 'first') return '首局';
  if (trend.direction === 'up') return `↑ ${trend.delta}`;
  if (trend.direction === 'down') return `↓ ${trend.delta}`;
  return '持平';
}

function trendTone(row: GameReportRow): string {
  if (row.trend.direction === 'up') return 'bg-[#e9f5ee] text-[#2f6b55]';
  if (row.trend.direction === 'down') return 'bg-[#fdeee9] text-[#9a4632]';
  return 'bg-[#f6e7d6] text-[#6b5040]';
}

function Row({ row, rank }: { row: GameReportRow; rank: number }) {
  const medal = rank === 0 ? '🥇' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : `${rank + 1}.`;
  return (
    <li
      className="flex items-center gap-2 rounded-2xl bg-[#fdf3e7] px-3 py-2"
      data-testid={`report-row-${rank}`}
    >
      <span className="w-6 shrink-0 text-center text-sm">{medal}</span>
      <span className="min-w-0 flex-1 truncate font-bold text-[#5b4032]">{row.title}</span>
      <span className="shrink-0 text-xs text-[#6b5040]">
        {row.plays} 局 · 最高 {row.best} 分
      </span>
      <span
        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${trendTone(row)}`}
        data-testid={`report-trend-${rank}`}
        data-direction={row.trend.direction}
        data-delta={row.trend.delta === null ? '' : row.trend.delta}
        title={row.trend.summary}
      >
        {trendText(row)}
      </span>
      <Stars n={row.stars} />
    </li>
  );
}

export default function GameReportCard({ report }: { report: GameReport }) {
  const { rows, totalPlays, gamesPlayed, todayPlays, weekPlays, totalStars, recent } = report;
  const maxStars = gamesPlayed * 3;
  const top = rows.slice(0, 5);

  return (
    <section
      className="rounded-3xl p-5 bg-white shadow-lg border-2 border-moko-purple/20 mb-4"
      data-testid="game-report"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#5b4032]">🎮 游戏乐园战绩</span>
        <span className="rounded-full bg-[#f3ecfa] px-3 py-1 text-xs font-bold text-[#5b4032]">
          近 {GAME_REPORT_WINDOW_DAYS} 天
        </span>
      </div>

      {totalPlays === 0 ? (
        <p className="text-sm text-[#6b5040]" data-testid="report-empty">
          这段时间还没有闯关记录。孩子端「游戏乐园」里的 {games.length} 个小游戏都会自动记战绩。
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-moko-rose/10 py-2">
              <div className="text-xl font-black text-[#5b4032]" data-testid="report-today">
                {todayPlays}
              </div>
              <div className="text-[11px] text-[#6b5040]">今日局数</div>
            </div>
            <div className="rounded-2xl bg-moko-blue/10 py-2">
              <div className="text-xl font-black text-[#5b4032]" data-testid="report-week">
                {weekPlays}
              </div>
              <div className="text-[11px] text-[#6b5040]">近 7 天局数</div>
            </div>
            <div className="rounded-2xl bg-moko-gold/10 py-2">
              <div className="text-xl font-black text-[#5b4032]" data-testid="report-games">
                {gamesPlayed}
              </div>
              <div className="text-[11px] text-[#6b5040]">玩过游戏</div>
            </div>
          </div>

          <p className="mb-3 text-xs text-[#6b5040]" data-testid="report-stars">
            ⭐ 累计 {totalStars} / {maxStars} 星（每个游戏玩够局数并升档才满星）
          </p>

          <ul className="space-y-2">
            {top.map((row, i) => (
              <Row key={row.gameId} row={row} rank={i} />
            ))}
          </ul>

          {recent.length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-xs font-bold text-[#6b5040]">最近玩的</div>
              <ul className="space-y-1">
                {recent.map((r, i) => (
                  <li
                    key={`${r.gameId}-${r.day}-${i}`}
                    className="flex items-center gap-2 text-xs text-[#6b5040]"
                    data-testid={`report-recent-${i}`}
                  >
                    <span className="w-14 shrink-0 text-[#8a7565]">{shortDay(r.day)}</span>
                    <span className="min-w-0 flex-1 truncate">{r.title}</span>
                    <span className="shrink-0 font-bold text-[#5b4032]">{r.score} 分</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
