'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  CAMERA_VIEW_LABELS,
  CAMERA_VIEW_ORDER,
  lockMessage,
  prefersReducedMotion,
  supportsWebGL,
  zoneAriaLabel,
  zoneCta,
  zoneArt,
  type CameraView,
  type IslandZone,
} from './adventure-3d-model';
import type { IslandStage } from './adventure-island-scene';

export interface AdventureIsland3DProps {
  zones: IslandZone[];
  prosperity: number;
  cleared: number;
  total: number;
  stars: number;
  nextHref: string | null;
  nextLabel: string | null;
}

/**
 * 萌可浮岛：/games/adventure 的 3D 黏土毛毡微缩主舞台（Mode A）。
 * 画布只负责氛围与点选；区域选择、锁定文案、关卡入口全部是真实 DOM 按钮，键盘与读屏都能用。
 * WebGL 不可用 / 舞台初始化失败时退回提示条，下方原有列表与领奖逻辑不受影响。
 */
export function AdventureIsland3D({
  zones,
  prosperity,
  cleared,
  total,
  stars,
  nextHref,
  nextLabel,
}: AdventureIsland3DProps) {
  // 本组件只在浏览器端挂载（页面用 next/dynamic ssr:false），惰性初始化避免首帧闪烁。
  const [supported] = useState<boolean | null>(() =>
    typeof window === 'undefined' ? null : supportsWebGL()
  );
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [activeView, setActiveView] = useState<CameraView | 'zone' | null>('overview');

  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<IslandStage | null>(null);
  const zonesRef = useRef(zones);
  const onZonePickedRef = useRef<(index: number) => void>(() => {});

  const selectZone = useCallback((index: number) => {
    setSelected(index);
    setActiveView('zone');
    stageRef.current?.focusZone(index);
  }, []);
  const goView = useCallback((view: CameraView) => {
    setActiveView(view);
    stageRef.current?.setView(view);
  }, []);

  useEffect(() => {
    onZonePickedRef.current = selectZone;
  }, [selectZone]);

  // 全局 1/2/3 切镜头，但在输入框里打字时不抢键。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const idx = ['1', '2', '3'].indexOf(e.key);
      if (idx < 0) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable)
        return;
      goView(CAMERA_VIEW_ORDER[idx]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goView]);

  useEffect(() => {
    zonesRef.current = zones;
    stageRef.current?.syncZones(zones);
  }, [zones]);

  useEffect(() => {
    if (supported !== true) return;
    let cancelled = false;
    let stage: IslandStage | null = null;
    void import('./adventure-island-scene')
      .then((mod) => {
        const host = hostRef.current;
        if (cancelled || !host) return;
        stage = mod.createIslandStage({
          container: host,
          reducedMotion: prefersReducedMotion(),
          onSelectZone: (index) => onZonePickedRef.current(index),
        });
        stageRef.current = stage;
        stage.syncZones(zonesRef.current);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      stageRef.current = null;
      stage?.dispose();
    };
  }, [supported]);

  const unsupported = supported === false || failed;
  const selectedZone = selected !== null ? zones[selected] : undefined;
  const cta = selectedZone ? zoneCta(selectedZone) : null;
  const lock = selectedZone ? lockMessage(selectedZone) : null;
  const selectedArt = selectedZone ? zoneArt(selectedZone.id) : undefined;

  return (
    <section
      data-testid="adventure-3d"
      aria-label="萌可浮岛 3D 冒险地图"
      className="mb-5 overflow-hidden rounded-3xl border-2 border-[#f3d9c2] bg-[#fff6ec] text-[#5b4032] shadow-[0_18px_40px_-18px_rgba(150,96,66,0.45)]"
    >
      <div className="relative">
        {unsupported ? (
          <div
            data-testid="adventure-3d-fallback"
            className="flex h-[132px] flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#dcefff] via-[#fff1e2] to-[#ffe4dc] px-4 text-center sm:h-[160px]"
          >
            <div className="text-2xl" aria-hidden="true">
              🏝️
            </div>
            <div className="text-sm font-black">3D 浮岛舞台暂不可用</div>
            <div className="text-[11px] font-bold text-[#8a6a55]">
              当前设备没开 WebGL，下面的区域按钮和关卡列表照常能闯关～
            </div>
            <div
              data-testid="adventure-3d-progress"
              className="mt-1 text-[11px] font-black text-[#c4703f]"
            >
              已通关 {cleared}/{total} · ★ {stars} · 繁荣度 {prosperity}
            </div>
          </div>
        ) : (
          <div
            ref={hostRef}
            data-testid="adventure-3d-host"
            aria-hidden="true"
            className="relative h-[330px] w-full touch-pan-y sm:h-[430px]"
          >
            {supported === null && (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#dcefff] via-[#fff1e2] to-[#ffe4dc] text-xs font-bold text-[#8a6a55]">
                正在搭建浮岛…
              </div>
            )}
          </div>
        )}

        {!unsupported && (
          <>
            <div
              data-testid="adventure-3d-hud"
              className="pointer-events-none absolute left-3 top-3 rounded-2xl bg-white/70 px-3 py-1.5 text-[11px] font-black leading-tight text-[#5b4032] ring-1 ring-white/70 backdrop-blur-sm"
            >
              <div>🏝️ 萌可浮岛</div>
              <div data-testid="adventure-3d-progress" className="mt-0.5 text-[#c4703f]">
                已通关 {cleared}/{total} · ★ {stars} · 繁荣度 {prosperity}
              </div>
            </div>
            <div
              role="group"
              aria-label="镜头视角"
              className="absolute bottom-3 right-3 flex gap-1.5"
            >
              {CAMERA_VIEW_ORDER.map((v, i) => (
                <button
                  key={v}
                  type="button"
                  data-testid={'adventure-cam-' + v}
                  aria-pressed={activeView === v}
                  title={'快捷键 ' + (i + 1)}
                  onClick={() => goView(v)}
                  className={
                    'rounded-full px-2.5 py-1 text-[11px] font-black transition active:scale-95 ' +
                    (activeView === v
                      ? 'bg-[#f2a66a] text-white shadow'
                      : 'bg-white/80 text-[#8a6a55] hover:bg-white')
                  }
                >
                  {CAMERA_VIEW_LABELS[v]}
                </button>
              ))}
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold text-[#8a6a55] sm:block">
              拖动旋转 · 双指/滚轮缩放 · 点小岛看区域
            </div>
          </>
        )}
      </div>

      <div
        role="group"
        aria-label="选择冒险区域"
        className="flex flex-wrap gap-1.5 border-t border-[#f1dcc8] bg-[#fdf0e2] px-3 py-2.5"
      >
        {zones.map((z, i) => {
          const art = zoneArt(z.id);
          return (
            <button
              key={z.id}
              type="button"
              data-testid={'adventure-zone-btn-' + i}
              aria-pressed={selected === i}
              aria-label={zoneAriaLabel(z)}
              onClick={() => selectZone(i)}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-black transition active:scale-95 ' +
                (selected === i
                  ? 'bg-[#f2a66a] text-white shadow'
                  : z.unlocked
                    ? 'bg-white text-[#5b4032] ring-1 ring-[#ecd6c1] hover:bg-[#fffaf4]'
                    : 'bg-[#efe2d5] text-[#a08a79] hover:bg-[#e9d9c9]')
              }
            >
              <span aria-hidden="true" className="inline-flex items-center">
                {z.unlocked ? (
                  art ? (
                    <Image
                      src={art.src}
                      alt=""
                      width={art.width}
                      height={art.height}
                      unoptimized
                      loading="eager"
                      className="h-4 w-auto object-contain"
                    />
                  ) : (
                    '🏝️'
                  )
                ) : (
                  '🔒'
                )}
              </span>{' '}
              {z.title}
            </button>
          );
        })}
      </div>

      {selectedZone && cta && (
        <div
          data-testid="adventure-zone-card"
          className="relative overflow-hidden border-t border-[#f1dcc8] bg-[#fff1e2] px-4 py-3"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-[#ffd0b3]/60 blur-2xl"
          />
          <div className="relative flex items-start justify-between gap-3">
            {selectedArt && (
              <Image
                src={selectedArt.src}
                alt=""
                aria-hidden="true"
                data-testid="adventure-zone-art"
                width={selectedArt.width}
                height={selectedArt.height}
                unoptimized
                className={
                  'mt-0.5 h-24 w-auto shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.5)] sm:h-28 ' +
                  (selectedZone.unlocked ? '' : 'grayscale opacity-70')
                }
              />
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-black tracking-[0.2em] text-[#c4703f]">
                第 {selectedZone.index} 区
              </div>
              <div className="text-base font-black leading-tight">{selectedZone.title}</div>
              <div className="text-xs font-bold text-[#8a6a55]">{selectedZone.subtitle}</div>
            </div>
            <button
              type="button"
              aria-label="收起区域卡片"
              data-testid="adventure-zone-close"
              onClick={() => {
                setSelected(null);
                setActiveView(null);
              }}
              className="shrink-0 rounded-full bg-white/80 px-2.5 py-0.5 text-sm font-black text-[#8a6a55] ring-1 ring-[#ecd6c1] hover:bg-white"
            >
              ×
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[#7d6353] ring-1 ring-[#ecd6c1]">
              已通关 {selectedZone.cleared}/{selectedZone.total}
            </span>
            <span className="rounded-full bg-[#ffe2c4] px-2.5 py-0.5 text-[#b4652f]">
              ★ {selectedZone.stars}
            </span>
          </div>
          {lock && (
            <div
              data-testid="adventure-zone-lock"
              className="mt-2 rounded-xl bg-white/70 px-3 py-1.5 text-xs font-bold text-[#7d6353] ring-1 ring-[#ecd6c1]"
            >
              {lock}
            </div>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link
              href={cta.href}
              data-testid="adventure-zone-cta"
              className="rounded-full bg-gradient-to-r from-[#f2a06a] to-[#e98a8a] px-4 py-1.5 text-xs font-black text-white shadow transition active:scale-95"
            >
              {cta.label}
            </Link>
            {selectedZone.unlocked && selectedZone.nextGameId && (
              <a
                href={'#layer-' + selectedZone.index}
                className="rounded-full bg-white/80 px-3 py-1.5 text-xs font-black text-[#7d6353] ring-1 ring-[#ecd6c1] hover:bg-white"
              >
                看本区全部关卡
              </a>
            )}
          </div>
        </div>
      )}

      {nextHref && nextLabel && (
        <div className="flex items-center justify-between gap-2 border-t border-[#f1dcc8] bg-white/70 px-3 py-2">
          <div
            data-testid="adventure-3d-next"
            className="min-w-0 truncate text-[11px] font-bold text-[#7d6353]"
          >
            🎯 下一关：{nextLabel}
          </div>
          <Link
            href={nextHref}
            className="shrink-0 rounded-full bg-[#f2a66a] px-3 py-1 text-[11px] font-black text-white shadow active:scale-95"
          >
            继续 →
          </Link>
        </div>
      )}
    </section>
  );
}

export default AdventureIsland3D;
