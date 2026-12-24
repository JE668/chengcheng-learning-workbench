import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { games } from '@/lib/moko';
import { MAP_LAYERS } from '@/lib/adventure-map';
import { invalidateGameStatsCache } from '@/lib/game-stats-client';
import { invalidateLayerRewardCache } from '@/lib/layer-reward-client';
import { claimLayerReward } from '@/lib/adventure-rewards';
import AdventurePage from './page';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 img 标签。
  default: ({ unoptimized: _unoptimized, ...props }: Record<string, unknown>) => (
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

vi.mock('@/lib/speak', () => ({
  speakZh: vi.fn(),
  speakEn: vi.fn(),
  speakPinyin: vi.fn(),
}));

/** 城堡状态 + 游戏统计 + 层奖励三份数据一起打桩（页面启动时会依次取）。 */
function mockCastle(
  prosperity: number,
  stats: Record<string, unknown> = {},
  claimed: string[] = []
) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: { method?: string }) =>
      Promise.resolve({
        // 统计接口会先看 r.ok，缺了它整份数据会被当成「接口挂了」静默丢弃。
        ok: true,
        json: () => {
          const u = String(url);
          if (u.includes('/api/games/layer-rewards')) {
            return Promise.resolve(init?.method === 'POST' ? { ok: true } : { claimed });
          }
          if (u.includes('/api/games/stats')) return Promise.resolve({ stats });
          return Promise.resolve({ prosperity });
        },
      })
    )
  );
}

const idx = (id: string) => games.findIndex((g) => g.id === id);

function markCleared(id: string, best = 42, plays = 2) {
  localStorage.setItem('cc:gameDiff:v1:' + id, JSON.stringify({ level: 1, avg: 20, plays }));
  localStorage.setItem('cc:gameDiff:v1:' + id + ':best', String(best));
}

beforeEach(() => {
  localStorage.clear();
  // 统计层有模块级缓存：不清掉会让下一个用例拿到上一个用例的服务端结果。
  invalidateGameStatsCache();
  invalidateLayerRewardCache();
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
    expect(screen.getByTestId('layer-2').textContent).toContain(
      '还要再通关 ' + Math.ceil(MAP_LAYERS[0].gameIds.length * 0.6) + ' 关'
    );
    expect(screen.getByTestId('layer-1').textContent).toContain(
      '0/' + MAP_LAYERS[0].gameIds.length
    );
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
    expect(screen.getByTestId('layer-1').textContent).toContain(
      '1/' + MAP_LAYERS[0].gameIds.length
    );
    expect(screen.getByTestId('adventure-next').textContent).toContain('拼音码头');
  });

  it('换设备 / 清缓存后，星星从服务端台账补回来', async () => {
    const id = MAP_LAYERS[0].gameIds[0];
    // 本地一片空白（模拟新手机），只有服务端记得这孩子玩过 7 局、最高第 2 档。
    mockCastle(0, { [id]: { best: 50, plays: 7, level: 2 } });
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('stars-' + idx(id)).textContent).toBe('★★★'));
    const card = screen.getByTestId('level-' + idx(id));
    expect(card.dataset.cleared).toBe('1');
    expect(card.textContent).toContain('50');
    expect(screen.getByTestId('adventure-progress').textContent).toContain('已通关 1');
  });

  it('服务端记录比本地少时，两边取大的（星星不倒退）', async () => {
    const id = MAP_LAYERS[0].gameIds[0];
    markCleared(id, 42, 2);
    mockCastle(0, { [id]: { best: 10, plays: 1, level: 1 } });
    render(<AdventurePage />);
    // 本地 2 局 / 42 分 → 1 星；若被服务端的 1 局 / 10 分覆盖，最高分会掉到 10。
    await waitFor(() => expect(screen.getByTestId('stars-' + idx(id)).textContent).toBe('★☆☆'));
    expect(screen.getByTestId('level-' + idx(id)).textContent).toContain('42');
  });

  it('上一层通关够了、繁荣度也到了，下一层才开', async () => {
    mockCastle(10);
    MAP_LAYERS[0].gameIds
      .slice(0, Math.ceil(MAP_LAYERS[0].gameIds.length * 0.6))
      .forEach((id) => markCleared(id, 30, 1));
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-2').dataset.unlocked).toBe('1'));
    expect(screen.getByTestId('level-' + idx(MAP_LAYERS[1].gameIds[2])).dataset.locked).toBe('0');
    expect(screen.getByTestId('layer-3').dataset.unlocked).toBe('0');
    const needWords = Math.ceil(MAP_LAYERS[1].gameIds.length * 0.6);
    expect(screen.getByTestId('layer-3').textContent).toContain('还要再通关 ' + needWords + ' 关');
  });

  it('两层都通关够了，只剩繁荣度不够时提示还差多少', async () => {
    mockCastle(10);
    MAP_LAYERS.slice(0, 2).forEach((layer) =>
      layer.gameIds
        .slice(0, Math.ceil(layer.gameIds.length * 0.6))
        .forEach((id) => markCleared(id, 30, 1))
    );
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-3').dataset.unlocked).toBe('0'));
    expect(screen.getByTestId('layer-3').textContent).toContain('繁荣度还差 15 点');
  });

  it('五个区各挂一条层奖励，一关没过时都还不能领', async () => {
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-reward-1')).toBeTruthy());
    expect(screen.getAllByTestId(/^layer-reward-/).length).toBe(5);
    expect(screen.getByTestId('layer-reward-1').dataset.claimable).toBe('0');
    expect(screen.getByTestId('layer-reward-1').dataset.claimed).toBe('0');
    expect(screen.getByTestId('layer-reward-1').textContent).toContain(
      '再通关 ' + Math.ceil(MAP_LAYERS[0].gameIds.length * 0.6) + ' 关'
    );
    expect(screen.getByTestId('layer-reward-3').textContent).toContain('开门后');
    expect(screen.getByTestId('adventure-progress').textContent).toContain('层奖励：已领 0/5');
    expect(screen.queryByTestId('reward-toast')).toBeNull();
  });

  it('通关到六成就能领奖励，领完写本地留痕并出现播报', async () => {
    MAP_LAYERS[0].gameIds
      .slice(0, Math.ceil(MAP_LAYERS[0].gameIds.length * 0.6))
      .forEach((id) => markCleared(id, 30, 1));
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-reward-1').dataset.claimable).toBe('1'));
    const bar = screen.getByTestId('layer-reward-1');
    expect(bar.textContent).toContain('可以领了');
    fireEvent.click(within(bar).getByRole('button'));
    await waitFor(() => expect(screen.getByTestId('layer-reward-1').dataset.claimed).toBe('1'));
    expect(screen.getByTestId('reward-toast').textContent).toContain('拼音勋章');
    expect(localStorage.getItem('cc:layerReward:v1:pinyin')).toBe('1');
    expect(screen.getByTestId('adventure-progress').textContent).toContain('层奖励：已领 1/5');
    expect(within(screen.getByTestId('layer-reward-1')).queryByRole('button')).toBeNull();
  });

  it('换设备后已领奖励从服务端台账补回来，本机留痕空白也不再出现领取按钮', async () => {
    mockCastle(0, {}, ['pinyin']);
    MAP_LAYERS[0].gameIds.slice(0, 3).forEach((id) => markCleared(id, 30, 1));
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-reward-1').dataset.claimed).toBe('1'));
    expect(screen.getByTestId('layer-reward-1').dataset.claimable).toBe('0');
    expect(screen.getByTestId('adventure-progress').textContent).toContain('层奖励：已领 1/5');
    expect(within(screen.getByTestId('layer-reward-1')).queryByRole('button')).toBeNull();
  });

  it('本机领过、台账还没记的，进页面时补记一次 POST', async () => {
    claimLayerReward('pinyin');
    mockCastle(0, {}, []);
    render(<AdventurePage />);
    await waitFor(() => expect(screen.getByTestId('layer-reward-1').dataset.claimed).toBe('1'));
    const fetchMock = globalThis.fetch as unknown as {
      mock: { calls: Array<[string, { method?: string }?]> };
    };
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([u, init]) => String(u).includes('/api/games/layer-rewards') && init?.method === 'POST'
        )
      ).toBe(true)
    );
  });
});
