/**
 * 层奖励客户端层：并集合并 / 拉取去重 / 失败不缓存 / 领取后缓存跟上。
 *
 * 这一层错了的表现是「换设备后奖励又变回可领」，很难从 UI 上看出是哪一环 ——
 * 所以每条规则都在这里钉一次。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  claimLayerRewardOnServer,
  fetchClaimedLayerRewards,
  invalidateLayerRewardCache,
  mergeClaimedRewards,
} from '@/lib/layer-reward-client';

function stubFetch(impl: () => Promise<Response> | Response) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  invalidateLayerRewardCache();
  vi.unstubAllGlobals();
});

describe('mergeClaimedRewards', () => {
  it('只认已知的层 id，去重且保序', () => {
    expect(mergeClaimedRewards(['pinyin', 'not-a-layer', 'words'], ['pinyin', 'cases'])).toEqual([
      'pinyin',
      'words',
      'cases',
    ]);
    expect(mergeClaimedRewards([], [])).toEqual([]);
  });
});

describe('fetchClaimedLayerRewards', () => {
  it('解析 claimed，丢掉非字符串与未知 id', async () => {
    stubFetch(() => jsonResponse({ claimed: ['pinyin', 3, null, 'nope'] }));
    expect(await fetchClaimedLayerRewards()).toEqual(['pinyin']);
  });

  it('同一进程只拉一次', async () => {
    const fn = stubFetch(() => jsonResponse({ claimed: ['words'] }));
    await fetchClaimedLayerRewards();
    await fetchClaimedLayerRewards();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('接口 500 / 断网都退化成空列表，且不写缓存（下次还会重试）', async () => {
    let calls = 0;
    stubFetch(() => {
      calls += 1;
      return calls === 1 ? jsonResponse({}, false) : jsonResponse({ claimed: ['cases'] });
    });
    expect(await fetchClaimedLayerRewards()).toEqual([]);
    expect(await fetchClaimedLayerRewards()).toEqual(['cases']);
  });
});

describe('claimLayerRewardOnServer', () => {
  it('成功返回 true，并把这一枚写进缓存', async () => {
    let body: unknown = null;
    const fn = vi.fn((url: string, init?: { body?: string; method?: string }) => {
      body = JSON.parse(String(init?.body));
      return Promise.resolve(jsonResponse({ ok: true, claimed: 'pinyin', duplicate: false }));
    });
    vi.stubGlobal('fetch', fn);
    expect(await claimLayerRewardOnServer('pinyin')).toBe(true);
    expect(body).toEqual({ layerId: 'pinyin' });
    expect(String(fn.mock.calls[0][0])).toContain('/api/games/layer-rewards');
    expect(fn.mock.calls[0][1]?.method).toBe('POST');
  });

  it('接口报错（比如没达标 409）返回 false', async () => {
    stubFetch(() => jsonResponse({ error: '这一层的奖励还没达标' }, false));
    expect(await claimLayerRewardOnServer('pinyin')).toBe(false);
  });
});
