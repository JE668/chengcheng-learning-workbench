import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { games } from '@/lib/moko';
import { MAP_LAYERS } from '@/lib/adventure-map';
import AdventurePage from './page';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 img 标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));

function mockCastle(prosperity: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ json: () => Promise.resolve({ prosperity }) }))
  );
}

const idx = (id: string) => games.findIndex((g) => g.id === id);

function markCleared(id: string, best = 42, plays = 2) {
  localStorage.setItem('cc:gameDiff:v1:' + id, JSON.stringify({ level: 1, avg: 20, plays }));
  localStorage.setItem('cc:gameDiff:v1:' + id + ':best', String(best));
}

beforeEach(() => {
  localStorage.clear();
  mockCastle(0);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('萌可冒险地图', () => {
  it('按 5 个主题区列出全部关卡，没开门的那一层每关都锁着', async () => {
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-5')).toBeTruthy());
    expect(screen.getByTestId('layer-1').dataset.unlocked).toBe('1');
    expect(screen.getByTestId('layer-2').dataset.unlocked).toBe('0');
    expect(screen.getByTestId('layer-2').textContent).toContain('还要再通关 3 关');
    expect(screen.getByTestId('layer-1').textContent).toContain('0/5');
    const first = MAP_LAYERS[0].gameIds;
    expect(screen.getByTestId('level-' + idx(first[0])).dataset.locked).toBe('0');
    expect(screen.getByTestId('level-' + idx(first[4])).dataset.locked).toBe('0');
    expect(screen.getByTestId('level-' + idx(MAP_LAYERS[1].gameIds[0])).dataset.locked).toBe('1');
    expect(screen.getByTestId('adventure-progress').textContent).toContain('已通关 0');
  });

  it('通关记录变成最佳分与星星，层进度和下一关跟着变', async () => {
    const id = MAP_LAYERS[0].gameIds[0];
    markCleared(id);
    render(<AdventurePage />);
    await waitFor(() =>
      expect(screen.getByTestId('adventure-progress').textContent).toContain('已通关 1')
    );
    const card = screen.getByTestId('level-' + idx(id));
    expect(card.dataset.cleared).toBe('1');
    expect(card.dataset.stars).toBe('1');
    expect(card.textContent).toContain('42');
    expect(screen.getByTestId('stars-' + idx(id)).textContent).toBe('★☆☆');
    expect(screen.getByTestId('layer-1').textContent).toContain('1/5');
    expect(screen.getByTestId('adventure-next').textContent).toContain('拼音码头');
  });

  it('上一层通关够了、繁荣度也到了，下一层才开', async () => {
    mockCastle(10);
    MAP_LAYERS[0].gameIds.slice(0, 3).forEach((id) => markCleared(id, 30, 1));
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-2').dataset.unlocked).toBe('1'));
    expect(screen.getByTestId('level-' + idx(MAP_LAYERS[1].gameIds[2])).dataset.locked).toBe('0');
    expect(screen.getByTestId('layer-3').dataset.unlocked).toBe('0');
    expect(screen.getByTestId('layer-3').textContent).toContain('还要再通关 3 关');
  });

  it('两层都通关够了，只剩繁荣度不够时提示还差多少', async () => {
    mockCastle(10);
    MAP_LAYERS.slice(0, 2).forEach((layer) =>
      layer.gameIds.slice(0, 3).forEach((id) => markCleared(id, 30, 1))
    );
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-3').dataset.unlocked).toBe('0'));
    expect(screen.getByTestId('layer-3').textContent).toContain('繁荣度还差 15 点');
  });
});
