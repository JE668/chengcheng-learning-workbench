import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (props: { src?: string; alt?: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt ?? ''} className={props.className} />
  ),
}));

import { HospitalTab } from './HospitalTab';
import { ParkTab, PARK_RIDES } from './ParkTab';
import { TABS, type StateView } from './types';
import { games } from '@/lib/moko';

function makeState(): StateView {
  return {
    today: '2026-12-25',
    sunlight: 0,
    starCoins: 0,
    prosperity: 5,
    streakDays: 1,
    shieldEquipped: 0,
    skin: 'default',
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

describe('萌可城堡页签', () => {
  it('按原版包含大厅、萌可医院、萌可游乐园', () => {
    const keys = TABS.map(([k]) => k);
    expect(keys).toEqual(expect.arrayContaining(['hall', 'hospital', 'park']));
  });
});

describe('HospitalTab 萌可医院', () => {
  it('显示医生萌可，并只把心情不足的萌可列为需要照顾', () => {
    const state = makeState();
    state.gallery = [
      { key: 'doc', name: '医生萌可', img: '/moko/doc.webp', emoji: '💉', color: '', owned: true },
    ];
    state.residents = [
      {
        key: 'a',
        name: '爱心萌可',
        img: '/a.webp',
        emoji: '💗',
        color: '',
        stage: 'settled',
        mood: 1,
        status: 'resident',
        progress: 0.2,
        nextStage: 'playing',
      },
      {
        key: 'b',
        name: '唱唱萌可',
        img: '/b.webp',
        emoji: '🎵',
        color: '',
        stage: 'friend',
        mood: 3,
        status: 'resident',
        progress: 1,
        nextStage: null,
      },
    ];
    const { container } = render(
      <HospitalTab state={state} busy={false} onUseSpray={() => {}} onGoShop={() => {}} />
    );
    expect(screen.getByText(/医生萌可/)).toBeTruthy();
    expect(container.textContent).toContain('需要照顾的萌可（1）');
    expect(container.textContent).toContain('爱心萌可');
    expect(container.textContent).not.toContain('唱唱萌可');
  });

  it('没有需要照顾的萌可、也没有捣蛋萌可时显示健康与安静文案', () => {
    render(
      <HospitalTab state={makeState()} busy={false} onUseSpray={() => {}} onGoShop={() => {}} />
    );
    expect(screen.getByText(/今天萌可们都健健康康/)).toBeTruthy();
    expect(screen.getByText(/医院里静悄悄的/)).toBeTruthy();
  });

  it('有捣蛋萌可且有喷雾：点击治疗按钮触发 onUseSpray', () => {
    const state = makeState();
    state.troublemakers = [{ key: 'naonao', name: '闹闹萌可', img: '/n.webp' }];
    state.inventory = { spray: 2 };
    const onUseSpray = vi.fn();
    render(<HospitalTab state={state} busy={false} onUseSpray={onUseSpray} onGoShop={() => {}} />);
    const btn = screen.getByRole('button', { name: /用魔法喷雾治疗并捉回/ });
    expect(btn.textContent).toContain('×2');
    fireEvent.click(btn);
    expect(onUseSpray).toHaveBeenCalledTimes(1);
  });

  it('有捣蛋萌可但没有喷雾：显示去商店按钮并回调 onGoShop', () => {
    const state = makeState();
    state.troublemakers = [{ key: 'mihu', name: '迷糊萌可', img: '' }];
    const onGoShop = vi.fn();
    render(<HospitalTab state={state} busy={false} onUseSpray={() => {}} onGoShop={onGoShop} />);
    fireEvent.click(screen.getByRole('button', { name: /去魔法商店换魔法喷雾/ }));
    expect(onGoShop).toHaveBeenCalledTimes(1);
  });
});

describe('ParkTab 萌可游乐园', () => {
  it('每个游乐项目都指向真实存在的闯关游戏', () => {
    const ids = new Set(games.map((g) => g.id));
    for (const ride of PARK_RIDES) {
      expect(ids.has(ride.gameId), ride.name + ' → ' + ride.gameId).toBe(true);
      expect(ride.name).toBeTruthy();
      expect(ride.desc).toBeTruthy();
    }
    expect(new Set(PARK_RIDES.map((r) => r.gameId)).size).toBe(PARK_RIDES.length);
  });

  it('渲染出指向 /games/<id> 的游乐项目链接', () => {
    const { container } = render(<ParkTab />);
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs.length).toBe(PARK_RIDES.length);
    expect(hrefs).toEqual(PARK_RIDES.map((r) => '/games/' + r.gameId));
    expect(container.textContent).toContain('萌可游乐园');
  });
});
