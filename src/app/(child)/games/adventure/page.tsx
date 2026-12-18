'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { games, mokoChars } from '@/lib/moko';
import { getGameStats } from '@/lib/game-difficulty';
import {
  levelStatuses,
  mapSummary,
  starMarks,
  type GameStat,
  type LevelStatus,
} from '@/lib/adventure-map';

/** 读一遍每个游戏的本地统计（档位 / 局数 / 最佳分），只在小客户端调用。 */
function readStats(): Record<string, GameStat> {
  const out: Record<string, GameStat> = {};
  for (const g of games) {
    const s = getGameStats(g.id);
    out[g.id] = { best: s.best, plays: s.plays, level: s.level };
  }
  return out;
}

export default function AdventurePage() {
  const [prosperity, setProsperity] = useState(0);
  const [levels, setLevels] = useState<LevelStatus[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/castle/state')
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        const p = Number(j?.prosperity) || 0;
        setProsperity(p);
        setLevels(levelStatuses(readStats(), p));
      })
      .catch(() => {
        if (!alive) return;
        setProsperity(0);
        setLevels(levelStatuses(readStats(), 0));
      });
    return () => {
      alive = false;
    };
  }, []);

  // 首帧与 SSR 保持一致（只有前 3 关可玩、全部未通关），读到真实数据后替换。
  const rows = levels ?? levelStatuses({}, prosperity);
  const summary = levels ? mapSummary(levels) : null;
  const percent = summary ? Math.round((summary.cleared / summary.total) * 100) : 0;

  return (
    <div data-testid="adventure-map" className="max-w-3xl mx-auto pb-28">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/games" className="text-violet-900 font-bold hover:underline">
          ‹ 游戏乐园
        </Link>
      </div>
      <h1 className="page-title mb-2">🗺️ 萌可冒险地图</h1>
      <p className="text-gray-600 mb-4">
        沿着萌可小路一路闯关！城堡越繁荣，解锁的关卡越多。当前繁荣度：
        <span className="font-black text-rose-600"> {prosperity}</span>
      </p>

      <div
        data-testid="adventure-progress"
        className="mb-5 rounded-3xl border-2 border-moko-purple/20 bg-white p-4 shadow-xl"
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-gray-500">闯关进度</div>
            <div className="text-2xl font-black text-violet-900">
              已通关 <span className="text-moko-purple">{summary ? summary.cleared : 0}</span>
              <span className="text-gray-400"> / {summary ? summary.total : games.length}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-gray-500">累计星星</div>
            <div className="text-xl font-black text-amber-500">{summary ? summary.stars : 0}</div>
          </div>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-moko-purple to-moko-pink transition-[width] duration-700"
            style={{ width: percent + '%' }}
          />
        </div>
        <div data-testid="adventure-next" className="mt-2 text-sm font-bold text-violet-900">
          {summary && summary.nextIndex !== null
            ? '🎯 下一关：第 ' + (summary.nextIndex + 1) + ' 关 · ' + games[summary.nextIndex].title
            : summary
              ? '🎉 能玩的关卡都满星啦，回城堡看看吧～'
              : '🎯 正在读取你的闯关记录…'}
        </div>
      </div>

      <div className="relative">
        {/* 蜿蜒小路 */}
        <div
          className="absolute left-1/2 top-0 bottom-0 w-1 -translate-x-1/2 bg-dashed bg-moko-purple/20"
          style={{ borderLeft: '3px dashed rgba(168,85,247,0.35)' }}
        />
        <div className="space-y-6">
          {rows.map((row) => {
            const g = games[row.index];
            const side = row.index % 2 === 0 ? 'left' : 'right';
            const isNext = summary?.nextIndex === row.index;
            const unlocked = row.unlocked;
            return (
              <div
                key={g.id}
                className={'relative flex ' + (side === 'left' ? 'justify-start' : 'justify-end')}
              >
                <div
                  data-testid={'level-' + row.index}
                  data-cleared={row.cleared ? '1' : '0'}
                  data-stars={row.stars}
                  data-locked={unlocked ? '0' : '1'}
                  className={
                    'w-[78%] sm:w-[60%] rounded-3xl p-4 shadow-xl border-2 transition ' +
                    (unlocked
                      ? 'bg-white border-moko-purple/30'
                      : 'bg-gray-100 border-gray-200 opacity-80') +
                    (isNext ? ' ring-4 ring-rose-300/70' : '')
                  }
                >
                  <div className="flex items-center gap-3">
                    <Image
                      src={mokoChars[g.mokoKey]?.img || '/moko/lemei.webp'}
                      alt={g.title}
                      width={64}
                      height={64}
                      className={
                        'w-16 h-16 rounded-2xl object-cover border-2 border-white shadow ' +
                        (unlocked ? '' : 'grayscale')
                      }
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-black text-violet-900 text-lg">
                        第 {row.index + 1} 关 · {g.title}
                      </div>
                      <div className="text-xs text-gray-500">{g.desc}</div>
                      <div className="text-[11px] text-gray-500 mt-1">{g.difficulty}</div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {row.cleared ? (
                      <>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">
                          🏅 最佳 {row.best}
                        </span>
                        <span
                          data-testid={'stars-' + row.index}
                          className="tracking-tight text-amber-500"
                        >
                          {starMarks(row.stars)}
                        </span>
                      </>
                    ) : unlocked ? (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-700">
                        ✨ 待通关
                      </span>
                    ) : (
                      <span className="rounded-full bg-gray-200 px-2 py-0.5 text-gray-500">
                        🔒 还差 {row.shortfall} 繁荣度
                      </span>
                    )}
                    {row.plays > 0 && <span className="text-gray-400">玩过 {row.plays} 局</span>}
                  </div>

                  <div className="mt-3">
                    {unlocked ? (
                      <Link
                        href={'/games/' + g.id}
                        className={
                          'block text-center py-2 rounded-full text-white font-black text-sm active:scale-95 transition ' +
                          (isNext
                            ? 'bg-gradient-to-r from-rose-500 to-moko-pink'
                            : 'bg-gradient-to-r from-moko-purple to-moko-violet')
                        }
                      >
                        {row.cleared ? '🔁 再玩一次' : isNext ? '🎯 继续闯关' : '▶ 开始闯关'}
                      </Link>
                    ) : (
                      <div className="text-center py-2 rounded-full bg-gray-200 text-gray-500 font-bold text-sm">
                        🔒 需繁荣度 {row.need}
                      </div>
                    )}
                  </div>
                </div>
                {/* 路标圆点 */}
                <div
                  className={
                    'absolute top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full border-4 border-white shadow ' +
                    (row.cleared ? 'bg-amber-400' : unlocked ? 'bg-moko-pink' : 'bg-gray-300')
                  }
                  style={{ [side === 'left' ? 'right' : 'left']: '-12px' }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-center text-xs text-gray-500 mt-8">
        多完成今日三科打卡、多玩已解锁的游戏，城堡会更繁荣，解锁更多关卡～
      </p>
    </div>
  );
}
