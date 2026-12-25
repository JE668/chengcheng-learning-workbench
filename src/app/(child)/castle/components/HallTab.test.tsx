import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (props: { src?: string; alt?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt ?? ''} className={props.className} />
  ),
}));

import { HallTab } from './HallTab';
import type { StateView } from './types';

function makeState(skin: string): StateView {
  return {
    today: '2026-12-25',
    sunlight: 0,
    starCoins: 0,
    prosperity: 12,
    streakDays: 1,
    shieldEquipped: 0,
    skin,
    checkins: {},
    residents: [],
    gallery: [],
    troublemakers: [],
    inventory: {},
    missedDays: [],
    canBuyShield: false,
    noStarToday: false,
    freezeCount: 0,
    harvestableStars: 0,
    friendTotal: 0,
    friendHarvestedToday: 0,
    penaltyAlert: '',
  };
}

describe('HallTab 大厅皮肤背景', () => {
  it.each([
    ['default', '#fff3e2', '梦幻城堡'],
    ['skin_star', '#dfe3fb', '星空城堡'],
    ['skin_candy', '#ffe2ef', '糖果城堡'],
    ['skin_ocean', '#d2effb', '海洋城堡'],
    ['skin_garden', '#e6f6df', '花园城堡'],
    ['skin_magic', '#ece0fb', '魔法城堡'],
  ])('皮肤 %s 渲染对应的背景与名称', (skin, color, name) => {
    render(<HallTab state={makeState(skin)} />);
    const hall = screen.getByTestId('castle-hall');
    expect(hall.getAttribute('data-skin')).toBe(skin);
    expect(hall.style.backgroundImage).toContain('linear-gradient');
    // 浏览器会把 hex 规范成 rgb()，两种写法都接受
    const css = hall.style.backgroundImage.toLowerCase();
    expect(css.includes(color.toLowerCase()) || css.includes(hexToRgb(color))).toBe(true);
    expect(screen.getByTestId('castle-hall-skin').textContent).toContain(name);
  });

  it('未知皮肤回退到默认梦幻城堡背景', () => {
    render(<HallTab state={makeState('skin_legacy_unknown')} />);
    const hall = screen.getByTestId('castle-hall');
    expect(hall.getAttribute('data-skin')).toBe('default');
    expect(screen.getByTestId('castle-hall-skin').textContent).toContain('梦幻城堡');
  });

  it('捣蛋萌可按传入列表逐个渲染头像，数量文案与头像数一致', () => {
    const state = makeState('default');
    state.troublemakers = [
      { key: 'naonao', name: '闹闹', img: '/moko/naonao.png' },
      { key: 'mihu', name: '迷糊', img: '/moko/mihu.png' },
    ];
    const { container } = render(<HallTab state={state} />);
    expect(container.querySelectorAll('img.trouble-fly').length).toBe(2);
    expect(screen.getByText(/2/)).toBeTruthy();
    expect(container.textContent).toContain('只捣蛋萌可溜进城堡捣乱');
  });
});

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
