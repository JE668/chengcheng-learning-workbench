import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 emoji 图片标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import CharacterMatch, {
  PAIRS,
  buildDeck,
  isPair,
  pairCountFor,
} from '@/components/games/CharacterMatch';
import { makeRng } from '@/lib/ga-engine';

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

function cards(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll('[data-testid="card"]')) as HTMLButtonElement[];
}

describe('pairCountFor / buildDeck / isPair · 翻牌规则纯函数', () => {
  it('每档牌数 = 组数 × 2，且组数随档位递增', () => {
    expect(pairCountFor(1)).toBe(6);
    expect(pairCountFor(2)).toBe(8);
    expect(pairCountFor(3)).toBe(10);
    expect(pairCountFor(0)).toBe(6);
    expect(pairCountFor(9)).toBe(10);
    [1, 2, 3].forEach((lv) => {
      const deck = buildDeck(makeRng(7), lv);
      expect(deck).toHaveLength(pairCountFor(lv) * 2);
      expect(deck.every((c) => PAIRS.some((p) => p.char === c.char))).toBe(true);
    });
  });

  it('每组恰好一张汉字牌和一张图画牌，pairId 不会被重复使用', () => {
    const deck = buildDeck(makeRng(11), 2);
    const byPair = new Map<number, typeof deck>();
    for (const c of deck) byPair.set(c.pairId, [...(byPair.get(c.pairId) ?? []), c]);
    expect(byPair.size).toBe(pairCountFor(2));
    for (const group of byPair.values()) {
      expect(group).toHaveLength(2);
      expect(group.map((c) => c.kind).sort()).toEqual(['char', 'word']);
      expect(isPair(group[0], group[1])).toBe(true);
    }
  });

  it('同种子牌局完全一致，不同种子会换牌序', () => {
    const a = buildDeck(makeRng(5), 1).map((c) => c.id + ':' + c.char);
    const b = buildDeck(makeRng(5), 1).map((c) => c.id + ':' + c.char);
    const c = buildDeck(makeRng(6), 1).map((x) => x.id + ':' + x.char);
    expect(a).toEqual(b);
    expect(a.join('|')).not.toBe(c.join('|'));
  });
});

describe('<CharacterMatch /> 组件', () => {
  it('首帧即有一桌扣着的牌（lv1 = 12 张，全部未翻开）', () => {
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const { container } = render(<CharacterMatch level={1} onFinish={() => {}} />);
    const all = cards(container);
    expect(all).toHaveLength(12);
    expect(all.every((b) => b.getAttribute('data-open') === '0')).toBe(true);
    expect(container.textContent).toContain('配对 0/6');
  });

  it('同一种子两次运行牌面一致', () => {
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const r1 = render(<CharacterMatch level={1} onFinish={() => {}} />);
    const t1 = r1.container.textContent;
    r1.unmount();
    const r2 = render(<CharacterMatch level={1} onFinish={() => {}} />);
    expect(r2.container.textContent).toBe(t1);
    r2.unmount();
  });

  it('翻开一张牌会显示牌面，配对成功留在桌上并加分', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const { container } = render(<CharacterMatch level={1} onFinish={() => {}} />);
    const deck = buildDeck(makeRng(5), 1);
    const first = cards(container)[0];
    fireEvent.click(first);
    expect(first.getAttribute('data-open')).toBe('1');
    // 找到第一张牌的同组伙伴（按钮顺序 = deck 顺序）
    const partnerIndex = deck.findIndex((c) => c.id !== deck[0].id && c.pairId === deck[0].pairId);
    fireEvent.click(cards(container)[partnerIndex]);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(container.textContent).toContain('配对 1/6');
    vi.useRealTimers();
  });

  it('配错两张会翻回去，配对计数不变', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const { container } = render(<CharacterMatch level={1} onFinish={() => {}} />);
    const deck = buildDeck(makeRng(5), 1);
    const otherIndex = deck.findIndex((c) => c.pairId !== deck[0].pairId);
    fireEvent.click(cards(container)[0]);
    fireEvent.click(cards(container)[otherIndex]);
    expect(cards(container)[0].getAttribute('data-open')).toBe('1');
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(cards(container)[0].getAttribute('data-open')).toBe('0');
    expect(container.textContent).toContain('配对 0/6');
    vi.useRealTimers();
  });

  it('全部配对后触发 onFinish（含剩余时间奖励分）', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    let score = -1;
    const { container } = render(<CharacterMatch level={1} onFinish={(s) => (score = s)} />);
    const deck = buildDeck(makeRng(5), 1);
    const pairs = new Map<number, number[]>();
    deck.forEach((c, i) => pairs.set(c.pairId, [...(pairs.get(c.pairId) ?? []), i]));
    for (const [a, b] of pairs.values()) {
      fireEvent.click(cards(container)[a]);
      fireEvent.click(cards(container)[b]);
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
    }
    expect(score).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});
