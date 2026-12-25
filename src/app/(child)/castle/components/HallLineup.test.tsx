import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (props: { src?: string; alt?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt ?? ''} className={props.className} />
  ),
}));

import { HallLineup, hallLineupSlots } from './HallLineup';
import type { StateView } from './types';

function makeState(owned: string[]): StateView {
  return {
    today: '2026-12-25',
    sunlight: 0,
    starCoins: 0,
    prosperity: 0,
    streakDays: 0,
    shieldEquipped: 0,
    skin: 'default',
    checkins: {},
    residents: [],
    gallery: owned.map((n) => ({
      key: 'k-' + n,
      name: n,
      img: '/moko/x.webp',
      emoji: '✨',
      color: '',
      owned: true,
    })),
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

describe('HallLineup 大厅固定站位', () => {
  it('乐美 + 六位皇室萌可共七个固定站位，坐标各不相同', () => {
    const slots = hallLineupSlots();
    expect(slots.map((s) => s.name)).toEqual([
      '乐美公主',
      '爱心萌可',
      '正正萌可',
      '勇气萌可',
      '盼盼萌可',
      '唱唱萌可',
      '幸福萌可',
    ]);
    expect(new Set(slots.map((s) => s.x + ',' + s.y)).size).toBe(7);
    expect(slots.every((s) => s.img.length > 0 && s.line.length > 0)).toBe(true);
  });

  it('渲染七个可点击按钮且初始显示提示', () => {
    render(<HallLineup state={makeState([])} />);
    const group = screen.getByRole('group', { name: '乐美和六位皇室萌可' });
    expect(group.querySelectorAll('button').length).toBe(7);
    expect(screen.queryByTestId('hall-lineup-bubble')).toBeNull();
    expect(screen.getByText(/点一点点站在大厅里的萌可/)).toBeTruthy();
  });

  it('已拥有的萌可点击后说出自己的台词与魔法道具', () => {
    render(<HallLineup state={makeState(['爱心萌可'])} />);
    fireEvent.click(screen.getByRole('button', { name: '爱心萌可' }));
    const bubble = screen.getByTestId('hall-lineup-bubble');
    expect(bubble.textContent).toContain('爱心萌可');
    expect(bubble.textContent).toContain('爱心光波');
    expect(bubble.textContent).toContain('魔法道具 ·');
    expect(screen.getByRole('button', { name: '爱心萌可' }).getAttribute('aria-pressed')).toBe(
      'true'
    );
  });

  it('未拥有的萌可点击后给出温柔的收集提示', () => {
    render(<HallLineup state={makeState([])} />);
    fireEvent.click(screen.getByRole('button', { name: '勇气萌可' }));
    const bubble = screen.getByTestId('hall-lineup-bubble');
    expect(bubble.textContent).toContain('还没来到你的城堡');
    expect(bubble.textContent).not.toContain('魔法道具');
  });

  it('再次点击同一只收起气泡，点击另一只切换台词', () => {
    render(<HallLineup state={makeState(['唱唱萌可', '幸福萌可'])} />);
    fireEvent.click(screen.getByRole('button', { name: '唱唱萌可' }));
    expect(screen.getByTestId('hall-lineup-bubble').textContent).toContain('唱唱萌可');
    fireEvent.click(screen.getByRole('button', { name: '幸福萌可' }));
    expect(screen.getByTestId('hall-lineup-bubble').textContent).toContain('幸福萌可');
    fireEvent.click(screen.getByRole('button', { name: '幸福萌可' }));
    expect(screen.queryByTestId('hall-lineup-bubble')).toBeNull();
  });

  it('乐美始终在场，点击可以说出引导语', () => {
    render(<HallLineup state={makeState([])} />);
    fireEvent.click(screen.getByRole('button', { name: '乐美公主' }));
    expect(screen.getByTestId('hall-lineup-bubble').textContent).toContain('萌可镜盒');
  });
});
