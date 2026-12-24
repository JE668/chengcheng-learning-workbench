import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AdventureIsland3D } from './AdventureIsland3D';
import type { IslandZone } from './adventure-3d-model';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：只要一个 img 标签，优化管线在 jsdom 里没意义。
  default: ({
    src,
    alt,
    width,
    height,
    unoptimized: _unoptimized,
    ...rest
  }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src as string}
      alt={(alt as string | undefined) ?? ''}
      width={width as number}
      height={height as number}
      {...rest}
    />
  ),
}));

const ZONES: IslandZone[] = [
  {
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
  },
  {
    id: 'words',
    index: 2,
    title: '字词集市',
    subtitle: '认字、偏旁拼字与听音取词',
    cleared: 0,
    total: 8,
    stars: 0,
    unlocked: true,
    blockedBy: 'none',
    clearedShortfall: 0,
    prosperityShortfall: 0,
    nextGameId: 'character-match',
    nextGameTitle: '识字配对',
  },
  {
    id: 'numbers',
    index: 3,
    title: '算术工坊',
    subtitle: '数感、凑十与量感',
    cleared: 0,
    total: 10,
    stars: 0,
    unlocked: true,
    blockedBy: 'none',
    clearedShortfall: 0,
    prosperityShortfall: 0,
    nextGameId: 'math-challenge',
    nextGameTitle: '计算挑战',
  },
  {
    id: 'cases',
    index: 4,
    title: '案卷与工厂街',
    subtitle: '位值进阶、查案推理与生态电学',
    cleared: 0,
    total: 15,
    stars: 0,
    unlocked: false,
    blockedBy: 'cleared',
    clearedShortfall: 4,
    prosperityShortfall: 0,
    nextGameId: 'food-chain',
    nextGameTitle: '食物链',
  },
  {
    id: 'training',
    index: 5,
    title: '守城训练场',
    subtitle: '专注、记忆、对局与对抗',
    cleared: 0,
    total: 7,
    stars: 0,
    unlocked: false,
    blockedBy: 'prosperity',
    clearedShortfall: 0,
    prosperityShortfall: 18,
  },
];

function renderIsland() {
  return render(
    <AdventureIsland3D
      zones={ZONES}
      prosperity={25}
      cleared={3}
      total={47}
      stars={5}
      nextHref="/games/pinyin-spell"
      nextLabel="拼音码头 · 拼音拼读"
    />
  );
}

beforeEach(() => {
  // jsdom 没有 WebGL：mock 掉 getContext，组件应退回提示条并保留可点的区域按钮。
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AdventureIsland3D', () => {
  it('WebGL 不可用时显示降级提示，HUD 进度仍正确', () => {
    renderIsland();
    expect(screen.getByTestId('adventure-3d-fallback').textContent).toContain(
      '3D 浮岛舞台暂不可用'
    );
    expect(screen.getByTestId('adventure-3d-progress').textContent).toContain('已通关 3/47');
    expect(screen.getByTestId('adventure-3d-progress').textContent).toContain('繁荣度 25');
    expect(screen.getByTestId('adventure-3d-next').textContent).toContain('拼音码头 · 拼音拼读');
  });

  it('五个区域都是真实按钮，点击解锁区域弹出卡片与游戏入口', () => {
    renderIsland();
    for (let i = 0; i < 5; i++) {
      expect(screen.getByTestId('adventure-zone-btn-' + i)).toBeTruthy();
    }
    fireEvent.click(screen.getByTestId('adventure-zone-btn-0'));
    const card = screen.getByTestId('adventure-zone-card');
    expect(card.textContent).toContain('第 1 区');
    expect(card.textContent).toContain('拼音码头');
    expect(card.textContent).toContain('已通关 3/7');
    const cta = screen.getByTestId('adventure-zone-cta');
    expect(cta.getAttribute('href')).toBe('/games/pinyin-spell');
    expect(cta.textContent).toContain('拼音拼读');
    expect(screen.queryByTestId('adventure-zone-lock')).toBeNull();
  });

  it('点击锁定区域显示锁定原因与回看列表入口', () => {
    renderIsland();
    fireEvent.click(screen.getByTestId('adventure-zone-btn-4'));
    expect(screen.getByTestId('adventure-zone-lock').textContent).toContain('城堡繁荣度还差 18 点');
    expect(screen.getByTestId('adventure-zone-cta').getAttribute('href')).toBe('#layer-5');
    fireEvent.click(screen.getByTestId('adventure-zone-btn-3'));
    expect(screen.getByTestId('adventure-zone-lock').textContent).toContain(
      '上一层还要再通关 4 关'
    );
  });

  it('区域按钮带进度 aria-label，关闭按钮能收起卡片', () => {
    renderIsland();
    const btn = screen.getByTestId('adventure-zone-btn-4');
    expect(btn.getAttribute('aria-label')).toContain('未解锁');
    fireEvent.click(screen.getByTestId('adventure-zone-btn-1'));
    expect(screen.getByTestId('adventure-zone-card')).toBeTruthy();
    fireEvent.click(screen.getByTestId('adventure-zone-close'));
    expect(screen.queryByTestId('adventure-zone-card')).toBeNull();
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('解锁区域用立绘当图标，卡片里放大图；锁定区域只给锁', () => {
    renderIsland();
    const unlocked = screen.getByTestId('adventure-zone-btn-0');
    expect(unlocked.querySelector('img')?.getAttribute('src')).toBe('/adventure/zones/pinyin.webp');
    const locked = screen.getByTestId('adventure-zone-btn-4');
    expect(locked.querySelector('img')).toBeNull();
    expect(locked.textContent).toContain('🔒');

    fireEvent.click(unlocked);
    const art = screen.getByTestId('adventure-zone-art');
    expect(art.getAttribute('src')).toBe('/adventure/zones/pinyin.webp');
    expect(art.className).toContain('object-contain');
    expect(art.className).not.toContain('grayscale');

    fireEvent.click(locked);
    const lockedArt = screen.getByTestId('adventure-zone-art');
    expect(lockedArt.getAttribute('src')).toBe('/adventure/zones/training.webp');
    expect(lockedArt.className).toContain('grayscale');
  });
});
