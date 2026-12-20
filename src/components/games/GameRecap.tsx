'use client';

import type { Recap } from '@/lib/game-recap';

/**
 * 结算页的「这局复盘」面板：把一局的错题/慢题/连击断点摆出来。
 *
 * 只吃 Recap（纯数据），不碰 localStorage——读写在 lib/game-recap 里，
 * 这样 47 个游戏无论是走 GameShell 还是自己的结算面板，都能复用同一块 UI。
 */
export default function GameRecap({
  recap,
  className = '',
}: {
  recap: Pick<Recap, 'lines'> | null;
  className?: string;
}) {
  if (!recap || !recap.lines.length) return null;
  return (
    <div
      data-testid="ga-recap"
      data-lines={recap.lines.length}
      className={
        'mb-4 rounded-2xl border border-violet-200/70 bg-violet-50/80 px-4 py-3 text-left ' +
        className
      }
    >
      <p className="mb-1.5 flex items-center gap-1 text-xs font-black text-violet-700">
        <span aria-hidden>📋</span> 这局复盘
      </p>
      <ul className="space-y-1">
        {recap.lines.map((line, i) => (
          <li
            key={i}
            data-testid={'ga-recap-line-' + i}
            className="text-xs font-bold leading-relaxed text-violet-900"
          >
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
