'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { games, mokoChars } from '@/lib/moko';
import { loadMergedGameStats } from '@/lib/game-stats-client';
import {
  claimLayerRewardOnServer,
  fetchClaimedLayerRewards,
  mergeClaimedRewards,
} from '@/lib/layer-reward-client';
import {
  claimLayerReward,
  layerRewardStatuses,
  readClaimedRewards,
  rewardSummary,
  type LayerRewardStatus,
} from '@/lib/adventure-rewards';
import { sfxStar } from '@/lib/sfx';
import { speakZh } from '@/lib/speak';
import {
  MAP_LAYERS,
  layerStatuses,
  levelStatuses,
  mapSummary,
  starMarks,
  type GameStat,
  type LayerStatus,
  type LevelStatus,
} from '@/lib/adventure-map';
import { zoneArt, type IslandZone } from '@/components/adventure/adventure-3d-model';

/** 3D 浮岛按路由懒加载：three 只在 /games/adventure 的浏览器端拉取，不进公共首屏。 */
const AdventureIsland3D = dynamic(
  () => import('@/components/adventure/AdventureIsland3D').then((m) => m.AdventureIsland3D),
  {
    ssr: false,
    loading: () => (
      <div
        data-testid="adventure-3d-loading"
        className="mb-5 h-[220px] animate-pulse rounded-3xl bg-gradient-to-br from-[#dcefff] via-[#fff1e2] to-[#ffe4dc] opacity-90"
      />
    ),
  }
);

interface Snapshot {
  levels: LevelStatus[];
  layers: LayerStatus[];
}

/**
 * 同一份繁荣度算两套视图：逐关状态与逐层状态，保证互相对得上。
 * stats 由调用方给：首帧本地缓存，读到服务端后传「本地 ⊕ 服务端」的结果。
 */
function snapshot(stats: Record<string, GameStat>, prosperity: number): Snapshot {
  return { levels: levelStatuses(stats, prosperity), layers: layerStatuses(stats, prosperity) };
}

/** 层横幅下面那一条奖励：没达标显示还差几关，达标给按钮，领过打勾。 */
function LayerRewardBar({
  reward,
  onClaim,
}: {
  reward?: LayerRewardStatus;
  onClaim: (rw: LayerRewardStatus) => void;
}) {
  if (!reward) return null;
  return (
    <div
      data-testid={'layer-reward-' + reward.index}
      data-claimed={reward.claimed ? '1' : '0'}
      data-claimable={reward.claimable ? '1' : '0'}
      className="mt-2 flex items-center gap-2 rounded-2xl border-2 border-dashed border-[#f0d08a] bg-[#fff8e6]/80 px-2.5 py-1.5"
    >
      <span className="text-lg leading-none">{reward.emoji}</span>
      <span className="min-w-0 flex-1 text-[11px] font-bold leading-tight text-[#7a4a00]">
        {reward.claimed
          ? '已领取「' + reward.title + '」'
          : reward.claimable
            ? '「' + reward.title + '」可以领了！'
            : reward.unlocked
              ? '再通关 ' + reward.remaining + ' 关领「' + reward.title + '」'
              : '本区开门后可领「' + reward.title + '」'}
      </span>
      {reward.claimable && (
        <button
          type="button"
          onClick={() => onClaim(reward)}
          className="shrink-0 rounded-full bg-gradient-to-r from-[#f6c56b] to-[#ee8f6b] px-2.5 py-1 text-[11px] font-black text-[#4a2c1c] shadow active:scale-95"
        >
          🎁 领取
        </button>
      )}
    </div>
  );
}

const THEMES = [
  'from-[#c5e6f8] to-[#a9dcd0]',
  'from-[#ffe3c8] to-[#f8c9a9]',
  'from-[#fde8bd] to-[#f4d29a]',
  'from-[#e8d9f6] to-[#d5c1ef]',
  'from-[#ffd9d2] to-[#f7c0b3]',
];

export default function AdventurePage() {
  const [prosperity, setProsperity] = useState(0);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [claimed, setClaimed] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // 繁荣度与游戏统计各走一条来源：前者是城堡状态，后者是 game_runs 台账。
    // 统计取「本地 ⊕ 服务端」——本地保证首帧和断网可用，服务端保证换设备不丢星星。
    (async () => {
      let prosperity = 0;
      try {
        const r = await fetch('/api/castle/state');
        const j = await r.json();
        prosperity = Number(j?.prosperity) || 0;
      } catch {
        prosperity = 0;
      }
      const stats = await loadMergedGameStats();
      // 已领奖励同理：本机留痕 ⊕ 服务端台账。领过就是领过，取并集永远安全。
      const localClaimed = readClaimedRewards();
      const serverClaimed = await fetchClaimedLayerRewards();
      if (!alive) return;
      setProsperity(prosperity);
      setSnap(snapshot(stats, prosperity));
      setClaimed(mergeClaimedRewards(localClaimed, serverClaimed));
      // 补记：上线服务端台账之前领过的奖励只在本机，这里顺手写进台账（服务端会再校验一次达标）。
      for (const id of localClaimed) {
        if (!serverClaimed.includes(id)) void claimLayerRewardOnServer(id);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 首帧与 SSR 一致（繁荣度 0、全部未通关），读到真实数据后整体替换。
  const base: Snapshot = snap ?? {
    levels: levelStatuses({}, prosperity),
    layers: layerStatuses({}, prosperity),
  };
  const rewards = layerRewardStatuses(base.layers, claimed);
  const rewardBox = rewardSummary(rewards);
  // 地图按「区 → 区内 gameIds」的顺序展示，「下一关」也要按同一顺序挑，
  // 否则会把高亮和「🎯 下一关」指到别的区去。
  const byId = new Map(base.levels.map((r) => [r.id, r]));
  const ordered = MAP_LAYERS.flatMap((l) => l.gameIds)
    .map((id) => byId.get(id))
    .filter((r): r is LevelStatus => r !== undefined);
  const summary = mapSummary(ordered.length > 0 ? ordered : base.levels);
  const percent = Math.round((summary.cleared / summary.total) * 100);
  const nextRow = summary.nextId ? base.levels.find((r) => r.id === summary.nextId) : undefined;
  const nextGame = summary.nextId ? games.find((g) => g.id === summary.nextId) : undefined;

  // 3D 浮岛的五区数据：直接由「层状态 + 关卡状态」派生，和下面列表、领奖逻辑同源。
  const islandZones: IslandZone[] = base.layers.map((layer, i) => {
    const ids = MAP_LAYERS[i]?.gameIds ?? [];
    const rows = ids
      .map((id) => base.levels.find((r) => r.id === id))
      .filter((r): r is LevelStatus => r !== undefined);
    const firstOpen = rows.find((r) => r.unlocked && !r.cleared) ?? rows.find((r) => r.unlocked);
    const g = firstOpen ? games.find((x) => x.id === firstOpen.id) : undefined;
    return {
      id: layer.id,
      index: layer.index,
      title: layer.title,
      subtitle: layer.subtitle,
      cleared: layer.cleared,
      total: layer.total,
      stars: layer.stars,
      unlocked: layer.unlocked,
      blockedBy: layer.blockedBy,
      clearedShortfall: layer.clearedShortfall,
      prosperityShortfall: layer.prosperityShortfall,
      nextGameId: g?.id,
      nextGameTitle: g?.title,
    };
  });

  /**
   * 领一枚层奖励：本地留痕先落地（音效 / 播报不等服务端），再写台账。
   * 台账失败不回滚 UI —— 下次进页面会从本机留痕重新补记，孩子不会看到「领了又变回去」。
   */
  function onClaim(rw: LayerRewardStatus) {
    if (!claimLayerReward(rw.id)) return;
    setClaimed((prev) => (prev.includes(rw.id) ? prev : [...prev, rw.id]));
    void claimLayerRewardOnServer(rw.id);
    setToast(rw.emoji + ' ' + rw.line);
    sfxStar();
    speakZh(rw.line);
  }

  return (
    <div data-testid="adventure-map" className="max-w-3xl mx-auto pb-28">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/games" className="text-[#8a5b46] font-bold hover:underline">
          ‹ 游戏乐园
        </Link>
      </div>
      <h1 className="page-title mb-2">🗺️ 萌可冒险地图</h1>
      <p className="text-[#6b5040] mb-4">
        整座地图分成 {MAP_LAYERS.length} 个区，一层通关够了才开下一层。当前繁荣度：
        <span className="font-black text-[#b0523a]"> {prosperity}</span>
      </p>

      <AdventureIsland3D
        zones={islandZones}
        prosperity={prosperity}
        cleared={summary.cleared}
        total={summary.total}
        stars={summary.stars}
        nextHref={nextGame ? '/games/' + nextGame.id : null}
        nextLabel={nextGame && nextRow ? nextRow.layerTitle + ' · ' + nextGame.title : null}
      />

      <div
        data-testid="adventure-progress"
        className="mb-5 rounded-3xl border-2 border-[#f0d9c4] bg-[#fff8f0] p-4 shadow-[0_16px_36px_-20px_rgba(150,96,66,0.5)]"
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#6b5040]">闯关进度</div>
            <div className="text-2xl font-black text-[#5b4032]">
              已通关 <span className="text-[#d08a5c]">{summary.cleared}</span>
              <span className="text-[#8a7565]"> / {summary.total}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-[#6b5040]">累计星星</div>
            <div className="text-xl font-black text-[#8a4a1f]">{summary.stars}</div>
          </div>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#f2e3d4]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#f4a26a] to-[#e98a8a] transition-[width] duration-700"
            style={{ width: percent + '%' }}
          />
        </div>
        <div className="mt-2 text-xs font-bold text-[#8a4a1f]">
          🎁 层奖励：已领 {rewardBox.claimed}/{rewardBox.total}
          {rewardBox.claimable > 0 ? ' · 有 ' + rewardBox.claimable + ' 枚可以领！' : ''}
        </div>
        {toast && (
          <div
            data-testid="reward-toast"
            role="status"
            className="mt-2 rounded-2xl border-2 border-[#f0d08a] bg-[#fff8e6] px-3 py-2 text-sm font-bold text-[#7a4a00]"
          >
            {toast}
          </div>
        )}

        <div data-testid="adventure-next" className="mt-2 text-sm font-bold text-[#5b4032]">
          {nextGame && nextRow
            ? '🎯 下一关：' + nextRow.layerTitle + ' · ' + nextGame.title
            : summary.allCleared
              ? '🎉 全部关卡都满星啦，回城堡看看吧～'
              : '🎯 先把开着门的关卡玩一玩吧～'}
        </div>
      </div>

      {base.layers.map((layer, i) => {
        const ids = MAP_LAYERS[i]?.gameIds ?? [];
        const theme = layer.unlocked ? THEMES[i % THEMES.length] : 'from-gray-300 to-gray-400';
        const art = zoneArt(layer.id);
        return (
          <section
            key={layer.id}
            id={'layer-' + layer.index}
            data-testid={'layer-' + layer.index}
            data-unlocked={layer.unlocked ? '1' : '0'}
            data-cleared={layer.cleared}
            data-total={layer.total}
            className="mb-5"
          >
            <div
              className={
                'relative overflow-hidden rounded-3xl bg-gradient-to-r p-3.5 text-[#4f3a2c] shadow-[0_14px_30px_-16px_rgba(150,96,66,0.55)] ' +
                theme
              }
            >
              <div className="relative flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black tracking-[0.2em] text-[#5f4636]/75">
                    第 {layer.index} 区
                  </div>
                  <div className="text-lg font-black leading-tight">{layer.title}</div>
                  <div className="text-[11px] text-[#5f4636]/85">{layer.subtitle}</div>
                </div>
                {art && (
                  <Image
                    src={art.src}
                    alt=""
                    aria-hidden="true"
                    width={art.width}
                    height={art.height}
                    unoptimized
                    loading="lazy"
                    className={
                      'pointer-events-none h-16 w-auto shrink-0 select-none object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)] sm:h-20 ' +
                      (layer.unlocked ? '' : 'opacity-45 grayscale')
                    }
                  />
                )}
                <div
                  data-testid={'layer-progress-' + layer.index}
                  className="shrink-0 rounded-2xl bg-white/60 px-2.5 py-1 text-right ring-1 ring-white/50"
                >
                  <div className="text-sm font-black leading-tight">
                    {layer.cleared}/{layer.total}
                  </div>
                  <div className="text-[10px] font-bold leading-tight">★ {layer.stars}</div>
                </div>
              </div>
              {!layer.unlocked && (
                <div className="relative mt-2 rounded-xl bg-white/60 px-2.5 py-1.5 text-[11px] font-bold text-[#6b5040]">
                  {layer.blockedBy === 'cleared'
                    ? '🔒 上一层还要再通关 ' + layer.clearedShortfall + ' 关才开门'
                    : '🔒 城堡繁荣度还差 ' + layer.prosperityShortfall + ' 点'}
                </div>
              )}
            </div>

            <LayerRewardBar reward={rewards[i]} onClaim={onClaim} />

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ids.map((id) => {
                const row = base.levels.find((r) => r.id === id);
                const g = games.find((x) => x.id === id);
                if (!row || !g) return null;
                const isNext = summary.nextId === id;
                return (
                  <div
                    key={id}
                    data-testid={'level-' + row.index}
                    data-game-id={id}
                    data-cleared={row.cleared ? '1' : '0'}
                    data-stars={row.stars}
                    data-locked={row.unlocked ? '0' : '1'}
                    className={
                      'flex flex-col rounded-2xl border-2 bg-white p-2.5 shadow transition ' +
                      (row.unlocked
                        ? 'border-[#ecd6c1]'
                        : 'border-[#ece3d8] bg-[#fbf7f1] opacity-80') +
                      (isNext ? ' ring-4 ring-[#e98a8a]/70' : '')
                    }
                  >
                    <div className="flex items-center gap-2">
                      <Image
                        src={mokoChars[g.mokoKey]?.img || '/moko/lemei.webp'}
                        alt={g.title}
                        width={44}
                        height={44}
                        className={
                          'h-11 w-11 shrink-0 rounded-xl border-2 border-white object-cover shadow ' +
                          (row.unlocked ? '' : 'grayscale')
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-black text-[#5b4032]">{g.title}</div>
                        <div className="line-clamp-2 text-[10px] leading-tight text-[#6b5040]">
                          {g.desc}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                      {row.cleared ? (
                        <>
                          <span className="rounded-full bg-[#fff1d0] px-1.5 py-0.5 text-[#8a4a1f]">
                            🏅 {row.best}
                          </span>
                          <span
                            data-testid={'stars-' + row.index}
                            className="tracking-tight text-[#8a4a1f]"
                          >
                            {starMarks(row.stars)}
                          </span>
                        </>
                      ) : row.unlocked ? (
                        <span className="rounded-full bg-[#ece1f6] px-1.5 py-0.5 text-[#6d4f8f]">
                          ✨ 待通关
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#f0e2d3] px-1.5 py-0.5 text-[#6b5040]">
                          🔒 未解锁
                        </span>
                      )}
                    </div>

                    <div className="mt-2">
                      {row.unlocked ? (
                        <Link
                          href={'/games/' + g.id}
                          className={
                            'block rounded-full py-1.5 text-center text-xs font-black text-white transition active:scale-95 ' +
                            (isNext
                              ? 'bg-gradient-to-r from-[#f29c6b] to-[#e98a8a]'
                              : 'bg-gradient-to-r from-[#e8a978] to-[#d9917a]')
                          }
                        >
                          {row.cleared ? '🔁 再玩' : isNext ? '🎯 继续' : '▶ 开始'}
                        </Link>
                      ) : (
                        <div className="rounded-full bg-[#f0e2d3] py-1.5 text-center text-xs font-bold text-[#6b5040]">
                          🔒 需繁荣度 {row.need}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <p className="mt-6 text-center text-xs text-[#6b5040]">
        多完成今日三科打卡、多玩已解锁的游戏，城堡会更繁荣，解锁更多区域～
      </p>
    </div>
  );
}
