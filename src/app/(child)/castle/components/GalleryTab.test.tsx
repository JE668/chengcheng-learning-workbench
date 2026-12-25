import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (props: { src?: string; alt?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt ?? ''} className={props.className} />
  ),
}));

import { GalleryTab } from './GalleryTab';
import type { StateView } from './types';

function galleryItem(
  name: string,
  owned = false,
  extra: Partial<StateView['gallery'][number]> = {}
) {
  return {
    key: 'k-' + name,
    name,
    img: '/moko/x.webp',
    emoji: '✨',
    color: 'text-moko-rose',
    category: 'royal',
    owned,
    ...extra,
  };
}

function makeState(names: [string, boolean][]): StateView {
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
    gallery: names.map(([n, o]) => galleryItem(n, o)),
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

describe('GalleryTab 图鉴按原版季数分组', () => {
  const names: [string, boolean][] = [
    ['爱心萌可', true],
    ['正正萌可', true],
    ['唱唱萌可', false],
    ['缤缤萌可', true],
    ['优雅萌可', false],
    ['乐美公主', true],
    ['未知萌可', false],
  ];

  it('按 S1 → S5 → S6 → 特别篇 的顺序分组展示', () => {
    render(<GalleryTab state={makeState(names)} />);
    const sections = screen.getAllByTestId(/^gallery-season-/);
    expect(sections.map((s) => s.getAttribute('data-testid'))).toEqual([
      'gallery-season-s1',
      'gallery-season-s5',
      'gallery-season-s6',
      'gallery-season-special',
    ]);
    expect(screen.getByTestId('gallery-season-s1').textContent).toContain('S1 奇妙萌可');
    expect(screen.getByTestId('gallery-season-s1').textContent).toContain('爱心萌可');
    expect(screen.getByTestId('gallery-season-s1').textContent).toContain('2/3');
    expect(screen.getByTestId('gallery-season-s1').textContent).not.toContain('缤缤萌可');
    expect(screen.getByTestId('gallery-season-s5').textContent).toContain('缤缤萌可');
    expect(screen.getByTestId('gallery-season-s6').textContent).toContain('优雅萌可');
    expect(screen.getByTestId('gallery-season-special').textContent).toContain('乐美公主');
    expect(screen.getByTestId('gallery-season-special').textContent).toContain('未知萌可');
  });

  it('未拥有的季不渲染空分组，总计数正确', () => {
    render(
      <GalleryTab
        state={makeState([
          ['爱心萌可', true],
          ['正正萌可', false],
        ])}
      />
    );
    expect(
      screen.getAllByTestId(/^gallery-season-/).map((s) => s.getAttribute('data-testid'))
    ).toEqual(['gallery-season-s1']);
    expect(screen.getByTestId('castle-gallery').textContent).toContain('已收集 1');
  });

  it('点击季数筛选只显示该季', () => {
    render(<GalleryTab state={makeState(names)} />);
    fireEvent.click(screen.getByTestId('gallery-filter-s5'));
    const sections = screen.getAllByTestId(/^gallery-season-/);
    expect(sections.map((s) => s.getAttribute('data-testid'))).toEqual(['gallery-season-s5']);
    expect(screen.getByTestId('gallery-filter-s5').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('gallery-filter-all'));
    expect(screen.getAllByTestId(/^gallery-season-/).length).toBe(4);
  });

  it('整季集齐时点亮全齐徽章和庆祝横幅', () => {
    render(
      <GalleryTab
        state={makeState([
          ['爱心萌可', true],
          ['正正萌可', true],
        ])}
      />
    );
    const s1 = screen.getByTestId('gallery-season-s1');
    expect(s1.textContent).toContain('本季全齐');
    expect(s1.textContent).toContain('集齐啦');
  });
});
