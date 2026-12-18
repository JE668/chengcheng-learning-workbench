import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { games } from '@/lib/moko';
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

beforeEach(() => {
  localStorage.clear();
  mockCastle(0);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('萌可冒险地图', () => {
  it('列出全部关卡，前 3 关可玩、第 4 关锁着', async () => {
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('level-21')).toBeTruthy());
    expect(screen.getByTestId('level-0').dataset.locked).toBe('0');
    expect(screen.getByTestId('level-2').dataset.locked).toBe('0');
    expect(screen.getByTestId('level-3').dataset.locked).toBe('1');
    expect(screen.getByTestId('level-3').textContent).toContain('需繁荣度 5');
  });

  it('通关记录变成最佳分与星星，进度和下一关跟着变', async () => {
    const id = games[0].id;
    localStorage.setItem('cc:gameDiff:v1:' + id, JSON.stringify({ level: 1, avg: 20, plays: 2 }));
    localStorage.setItem('cc:gameDiff:v1:' + id + ':best', '42');
    render(<AdventurePage />);
    await waitFor(() =>
      expect(screen.getByTestId('adventure-progress').textContent).toContain('已通关 1')
    );
    const first = screen.getByTestId('level-0');
    expect(first.dataset.cleared).toBe('1');
    expect(first.dataset.stars).toBe('1');
    expect(first.textContent).toContain('最佳 42');
    expect(screen.getByTestId('stars-0').textContent).toBe('★☆☆');
    expect(screen.getByTestId('adventure-next').textContent).toContain('第 2 关');
  });

  it('繁荣度上去了会多开几关，没开的显示还差多少', async () => {
    mockCastle(15);
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('level-5').dataset.locked).toBe('0'));
    expect(screen.getByTestId('level-6').dataset.locked).toBe('1');
    expect(screen.getByTestId('level-6').textContent).toContain('还差 5 繁荣度');
  });
});
