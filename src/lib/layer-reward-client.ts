/**
 * 层奖励的服务端一侧：拉「已领列表」、领一枚、合并本地留痕。
 *
 * 规则和星星 / 默契一致——本机是缓存，台账是底账，两边取并集：
 *   领过就是领过（单调不减），所以并集永远安全，不需要比大小。
 * 这样老设备上已领的不会因为服务端还没有而变回可领，
 * 新设备上也不会因为本地空白而把已领的再领一遍。
 */
import { LAYER_REWARDS } from '@/lib/adventure-rewards';

export const LAYER_REWARDS_ENDPOINT = '/api/games/layer-rewards';

let cache: string[] | null = null;
let inflight: Promise<string[] | null> | null = null;

/** 只认 LAYER_REWARDS 里存在的 id，顺带去重、保序。 */
export function mergeClaimedRewards(...sources: ReadonlyArray<readonly string[]>): string[] {
  const out: string[] = [];
  for (const src of sources) {
    for (const id of src) {
      if (!Object.prototype.hasOwnProperty.call(LAYER_REWARDS, id)) continue;
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}

async function loadServerClaimed(): Promise<string[] | null> {
  try {
    const r = await fetch(LAYER_REWARDS_ENDPOINT, { cache: 'no-store' });
    if (!r.ok) return null;
    const j: unknown = await r.json();
    const raw = (j as { claimed?: unknown } | null)?.claimed;
    if (!Array.isArray(raw)) return null;
    return mergeClaimedRewards(raw.filter((x): x is string => typeof x === 'string'));
  } catch {
    return null;
  }
}

/** 已领列表：本进程只拉一次；失败不缓存，下次进页面会重试。 */
export async function fetchClaimedLayerRewards(): Promise<string[]> {
  if (cache) return cache;
  if (!inflight) {
    inflight = loadServerClaimed()
      .then((list) => {
        if (list) cache = list;
        return list;
      })
      .finally(() => {
        inflight = null;
      });
  }
  const list = await inflight;
  return list ?? [];
}

/** 领一枚：服务端返回 ok 才算成功（重复领取也算成功，duplicate 字段只用于日志）。 */
export async function claimLayerRewardOnServer(layerId: string): Promise<boolean> {
  try {
    const r = await fetch(LAYER_REWARDS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ layerId }),
    });
    if (!r.ok) return false;
    const j: unknown = await r.json().catch(() => null);
    if ((j as { ok?: unknown } | null)?.ok !== true) return false;
    // 领取成功后让缓存跟上，避免同一会话里再拉一次时又把旧的空列表带回来。
    cache = mergeClaimedRewards(cache ?? [], [layerId]);
    return true;
  } catch {
    return false;
  }
}

export function invalidateLayerRewardCache(): void {
  cache = null;
  inflight = null;
}
