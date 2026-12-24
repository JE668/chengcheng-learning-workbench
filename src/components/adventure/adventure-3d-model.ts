// 萌可浮岛 3D 冒险地图：纯数据视图模型（不依赖 three，可在 jsdom 下单测）。

export interface IslandZone {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  cleared: number;
  total: number;
  stars: number;
  unlocked: boolean;
  blockedBy: 'none' | 'cleared' | 'prosperity';
  clearedShortfall: number;
  prosperityShortfall: number;
  nextGameId?: string;
  nextGameTitle?: string;
}

export type CameraView = 'overview' | 'low' | 'castle';

export const CAMERA_VIEW_ORDER: CameraView[] = ['overview', 'low', 'castle'];

export const CAMERA_VIEW_LABELS: Record<CameraView, string> = {
  overview: '全景',
  low: '码头集市',
  castle: '城堡区',
};

/** 锁定原因文案：与页面列表区的口径完全一致，孩子在两处看到同一句话。 */
export function lockMessage(zone: IslandZone): string | null {
  if (zone.unlocked) return null;
  if (zone.blockedBy === 'cleared') {
    return '🔒 上一层还要再通关 ' + zone.clearedShortfall + ' 关才开门';
  }
  return '🔒 城堡繁荣度还差 ' + zone.prosperityShortfall + ' 点';
}

/** 区域卡片的主按钮：解锁且有下一关 → 直达该游戏；否则回看下方对应关卡列表。 */
export function zoneCta(zone: IslandZone): { href: string; label: string } {
  if (zone.unlocked && zone.nextGameId) {
    return {
      href: '/games/' + zone.nextGameId,
      label: '▶ 进入 ' + (zone.nextGameTitle ?? '下一关'),
    };
  }
  if (zone.unlocked) {
    return {
      href: '#layer-' + zone.index,
      label: zone.cleared >= zone.total ? '🎉 本区已通关 · 回看关卡' : '查看本区关卡',
    };
  }
  return { href: '#layer-' + zone.index, label: '查看本区关卡' };
}

/** 区域按钮的 aria-label：把进度和锁定状态也念给读屏。 */
export function zoneAriaLabel(zone: IslandZone): string {
  const base =
    '第 ' +
    zone.index +
    ' 区 ' +
    zone.title +
    '，已通关 ' +
    zone.cleared +
    '/' +
    zone.total +
    '，' +
    zone.stars +
    ' 颗星';
  if (zone.unlocked) return base;
  return base + '，未解锁：' + (lockMessage(zone) ?? '');
}

/** 每个区域的手绘低面微缩立绘：SenseNova 生成、去白底后的透明 webp，放在 public/adventure/zones/。 */
export interface ZoneArt {
  /** public 下的路径：next/image 与 THREE.TextureLoader 共用同一 URL，浏览器只下一次。 */
  src: string;
  /** 原始像素尺寸，供 next/image 计算比例。 */
  width: number;
  height: number;
  /** 立牌在 3D 场景里的世界高度（统一视觉重量，同时让五个区域的重心各不相同）。 */
  standeeHeight: number;
}

export const ZONE_ART: Record<string, ZoneArt> = {
  pinyin: { src: '/adventure/zones/pinyin.webp', width: 796, height: 720, standeeHeight: 3.0 },
  words: { src: '/adventure/zones/words.webp', width: 842, height: 720, standeeHeight: 2.95 },
  numbers: { src: '/adventure/zones/numbers.webp', width: 575, height: 720, standeeHeight: 3.4 },
  cases: { src: '/adventure/zones/cases.webp', width: 501, height: 720, standeeHeight: 3.5 },
  training: { src: '/adventure/zones/training.webp', width: 437, height: 720, standeeHeight: 3.8 },
};

/** 按区域 id 取立绘；未知 id（例如未来新增区域）返回 undefined，调用方自己兜底。 */
export function zoneArt(id: string | undefined | null): ZoneArt | undefined {
  if (!id) return undefined;
  return ZONE_ART[id];
}

/** 不加载 three 的 WebGL 能力探测；jsdom / 老设备返回 false。 */
export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** 读系统「减少动态效果」偏好；SSR 或旧浏览器返回 false。 */
export function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}
