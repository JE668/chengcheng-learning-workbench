// @vitest-environment node
/**
 * 层奖励台账（layer_rewards）的回归：
 *   - 领取是幂等的：同一 (child_id, layer_id) 只有第一次算成功
 *   - 多娃隔离：别的孩子领了不影响本娃
 *
 * 幂等靠主键 + INSERT OR IGNORE，而不是「先 SELECT 再 INSERT」——
 * 后者在并发点两下时会双写。这里用真库验，替身测不出唯一约束。
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb, ensureSchema } from '@/lib/db';
import { claimLayerRewardRow, getClaimedLayerRewards } from './layer-rewards';

const CHILD = 9401;
const OTHER = 9402;

beforeAll(async () => {
  await ensureSchema();
  for (const [id, name] of [
    [CHILD, 'reward-child'],
    [OTHER, 'reward-other'],
  ] as const) {
    await getDb().execute({
      sql: "INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, '', 'child', '奖励娃')",
      args: [id, name],
    });
  }
});

beforeEach(async () => {
  await getDb().execute({ sql: 'DELETE FROM layer_rewards', args: [] });
});

describe('layer_rewards 台账', () => {
  it('没领过时返回空列表', async () => {
    expect(await getClaimedLayerRewards(CHILD)).toEqual([]);
  });

  it('第一次领取成功，第二次返回 false，列表里仍只有一枚', async () => {
    expect(await claimLayerRewardRow(CHILD, 'pinyin')).toBe(true);
    expect(await claimLayerRewardRow(CHILD, 'pinyin')).toBe(false);
    expect(await getClaimedLayerRewards(CHILD)).toEqual(['pinyin']);
  });

  it('两个孩子各自记账，互不影响', async () => {
    await claimLayerRewardRow(CHILD, 'pinyin');
    await claimLayerRewardRow(OTHER, 'words');
    expect(await getClaimedLayerRewards(CHILD)).toEqual(['pinyin']);
    expect(await getClaimedLayerRewards(OTHER)).toEqual(['words']);
  });
});
