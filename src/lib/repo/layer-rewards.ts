/**
 * 层奖励领取台账（layer_rewards）仓储层。
 *
 * 一枚层奖励 = 一层（pinyin / words / numbers / cases / training）通关到 60% 后可以领一次。
 * 领取状态原先只写 localStorage，换设备 / 清缓存后会「重新变回可领」，
 * 于是同一枚奖励能领两次、顶部「已领 N/5」也跟着退回去。
 *
 * 主键 (child_id, layer_id) 让「重复领取」在数据库层面就是不可能：
 * claimLayerReward 用 INSERT OR IGNORE，返回 rowsAffected 判断这次到底有没有新增一行。
 * 这样并发点两下也只会成功一次，不需要先 SELECT 再 INSERT。
 */
import { getDb } from '@/lib/db';

/** 本孩子已经领过的层 id（顺序不保证，调用方当集合用）。 */
export async function getClaimedLayerRewards(childId: number): Promise<string[]> {
  const res = await getDb().execute({
    sql: 'SELECT layer_id FROM layer_rewards WHERE child_id = ? ORDER BY claimed_at',
    args: [childId],
  });
  return res.rows.map((r) => String(r.layer_id));
}

/**
 * 记一次领取。已经领过返回 false（幂等），本次新增返回 true。
 * 达标校验不在这里做：那需要繁荣度与逐关成绩，属于接口层（见 /api/games/layer-rewards）。
 */
export async function claimLayerRewardRow(childId: number, layerId: string): Promise<boolean> {
  const res = await getDb().execute({
    sql: 'INSERT OR IGNORE INTO layer_rewards (child_id, layer_id) VALUES (?, ?)',
    args: [childId, layerId],
  });
  return res.rowsAffected > 0;
}
