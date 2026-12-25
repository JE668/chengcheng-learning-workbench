'use client';

import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion, supportsWebGL } from '@/components/adventure/adventure-3d-model';
import type { CastleStage } from './castle-exterior-scene';
import { castleSkinTheme } from './castle-skins';

/** 与 castle-exterior-scene.lanternCount 同步；组件不直接 import 场景模块，避免 three 进首屏。 */
export function lanternPreview(prosperity: number): number {
  if (!Number.isFinite(prosperity) || prosperity <= 0) return 0;
  return Math.min(12, Math.round(prosperity / 3));
}

/** 萌可城堡 3D 外景（/castle）：页面用 next/dynamic ssr:false 加载；WebGL 不可用时退回提示卡，下方功能不受影响。
 * `skin` 决定城堡配色与天空背景：切换皮肤时释放旧场景并按新色板重建（约数十个低面网格，代价很小）。 */
export function CastleExterior3D({
  prosperity = 0,
  skin = 'default',
}: {
  prosperity?: number;
  skin?: string;
}) {
  const [supported] = useState<boolean | null>(() =>
    typeof window === 'undefined' ? null : supportsWebGL()
  );
  const [failed, setFailed] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<CastleStage | null>(null);
  const prosperityRef = useRef(prosperity);

  useEffect(() => {
    if (supported !== true) return;
    let cancelled = false;
    let stage: CastleStage | null = null;
    void import('./castle-exterior-scene')
      .then((mod) => {
        const host = hostRef.current;
        if (cancelled || !host) return;
        stage = mod.createCastleStage({
          container: host,
          reducedMotion: prefersReducedMotion(),
          prosperity: prosperityRef.current,
          skin,
        });
        stageRef.current = stage;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      stageRef.current = null;
      stage?.dispose();
    };
  }, [supported, skin]);

  useEffect(() => {
    prosperityRef.current = prosperity;
    stageRef.current?.setProsperity(prosperity);
  }, [prosperity]);

  const unsupported = supported === false || failed;
  const lanterns = lanternPreview(prosperity);
  const theme = castleSkinTheme(skin);

  return (
    <section
      data-testid="castle-3d"
      data-skin={theme.key}
      aria-label="萌可城堡 3D 外景"
      className="mb-4 overflow-hidden rounded-[2rem] border-2 border-[#f3d9c2] bg-gradient-to-b from-[#dcefff] via-[#fff1e2] to-[#ffe4dc] shadow-[0_14px_30px_-18px_rgba(150,96,66,0.5)]"
      style={{ backgroundImage: theme.skyImage }}
    >
      {unsupported ? (
        <div
          data-testid="castle-3d-fallback"
          className="flex h-[180px] flex-col items-center justify-center gap-1 px-4 text-center text-[#5b4032] sm:h-[240px]"
        >
          <div className="text-3xl" aria-hidden="true">
            🏰
          </div>
          <div className="text-sm font-black">3D 城堡外景暂不可用</div>
          <div className="text-[11px] font-bold text-[#8a6a55]">
            当前设备没开 WebGL，下面的繁荣度、背包和商店照常能用～
          </div>
        </div>
      ) : (
        <div className="relative">
          <div
            ref={hostRef}
            data-testid="castle-3d-host"
            aria-hidden="true"
            className="relative h-[220px] w-full touch-pan-y sm:h-[300px]"
          >
            {supported === null && (
              <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#8a6a55]">
                正在搭建城堡外景…
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute left-3 top-3 rounded-2xl bg-white/70 px-3 py-1.5 text-[11px] font-black leading-tight text-[#5b4032] ring-1 ring-white/70 backdrop-blur-sm">
            <div>
              {theme.emoji} {theme.name}
            </div>
            <div data-testid="castle-3d-progress" className="mt-0.5 text-[#c4703f]">
              繁荣度 {prosperity} · 灯笼 {lanterns}/12
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-white/60 px-2.5 py-1 text-[10px] font-bold text-[#7a5a44]">
            拖动旋转 · 当前皮肤生效中
          </div>
        </div>
      )}
    </section>
  );
}
