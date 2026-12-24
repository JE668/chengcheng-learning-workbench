import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAMERA_VIEW_ORDER,
  ZONE_ART,
  lockMessage,
  supportsWebGL,
  zoneArt,
  zoneAriaLabel,
  zoneCta,
  type IslandZone,
} from './adventure-3d-model';

function zone(patch: Partial<IslandZone> = {}): IslandZone {
  return {
    id: 'pinyin',
    index: 1,
    title: '拼音码头',
    subtitle: '声母韵母、声调拼读与英语启蒙',
    cleared: 3,
    total: 7,
    stars: 5,
    unlocked: true,
    blockedBy: 'none',
    clearedShortfall: 0,
    prosperityShortfall: 0,
    nextGameId: 'pinyin-spell',
    nextGameTitle: '拼音拼读',
    ...patch,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('adventure-3d-model', () => {
  it('解锁区域没有锁定文案，锁定原因与列表区口径一致', () => {
    expect(lockMessage(zone())).toBeNull();
    expect(lockMessage(zone({ unlocked: false, blockedBy: 'cleared', clearedShortfall: 2 }))).toBe(
      '🔒 上一层还要再通关 2 关才开门'
    );
    expect(
      lockMessage(zone({ unlocked: false, blockedBy: 'prosperity', prosperityShortfall: 18 }))
    ).toBe('🔒 城堡繁荣度还差 18 点');
  });

  it('区域卡片的主按钮：有下一关直达游戏，通关完或锁定则回看本区列表', () => {
    expect(zoneCta(zone())).toEqual({ href: '/games/pinyin-spell', label: '▶ 进入 拼音拼读' });
    const done = zoneCta(zone({ cleared: 7, nextGameId: undefined, nextGameTitle: undefined }));
    expect(done.href).toBe('#layer-1');
    expect(done.label).toContain('回看关卡');
    const locked = zoneCta(
      zone({ index: 5, unlocked: false, blockedBy: 'prosperity', prosperityShortfall: 18 })
    );
    expect(locked).toEqual({ href: '#layer-5', label: '查看本区关卡' });
  });

  it('aria-label 把进度与未解锁信息一起念出来', () => {
    expect(zoneAriaLabel(zone())).toContain('拼音码头');
    expect(zoneAriaLabel(zone())).toContain('已通关 3/7');
    const locked = zoneAriaLabel(
      zone({ unlocked: false, blockedBy: 'prosperity', prosperityShortfall: 18 })
    );
    expect(locked).toContain('未解锁');
    expect(locked).toContain('繁荣度还差 18 点');
  });

  it('镜头书签固定三个，快捷键顺序与标签一一对应', () => {
    expect(CAMERA_VIEW_ORDER).toEqual(['overview', 'low', 'castle']);
  });

  it('五个区域都有透明立绘资产，路径、像素尺寸与台地比例都合法', () => {
    expect(Object.keys(ZONE_ART)).toEqual(['pinyin', 'words', 'numbers', 'cases', 'training']);
    for (const id of Object.keys(ZONE_ART)) {
      const art = ZONE_ART[id];
      expect(art.src).toBe('/adventure/zones/' + id + '.webp');
      expect(art.height).toBe(720);
      expect(art.width).toBeGreaterThan(400);
      expect(art.standeeHeight).toBeGreaterThanOrEqual(2);
      expect(art.standeeHeight).toBeLessThanOrEqual(4);
    }
    // 越靠后的区域越窄越高（城堡塔楼），立绘宽度顺序要和台地视觉重量一致。
    expect(ZONE_ART.training.width).toBeLessThan(ZONE_ART.words.width);
    expect(zoneArt('pinyin')?.src).toBe('/adventure/zones/pinyin.webp');
    expect(zoneArt('unknown')).toBeUndefined();
    expect(zoneArt(null)).toBeUndefined();
  });

  it('supportsWebGL：拿不到上下文或抛错时返回 false', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(supportsWebGL()).toBe(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(supportsWebGL()).toBe(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    expect(supportsWebGL()).toBe(true);
  });
});
