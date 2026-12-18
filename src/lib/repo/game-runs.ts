/**
 * 游戏服务端台账（game_runs）仓储层。
 *
 * 一局游戏的生命周期：
 *   POST /api/games/run        → createGameRun：发一个只有服务端知道的随机种子
 *   客户端用这个种子出题（同一份 src/lib/game-rules/* 纯函数）并记录作答流水
 *   POST /api/games/run/finish → getGameRun → verifyGameRun 重放算分 → settleGameRun
 *
 * 状态机只有 active → settled 一条边；settleGameRun 的 `AND status = 'active'` 是
 * 幂等的最后一道闸门（并发重复提交时只有一条 UPDATE 生效，调用方按返回值决定是否重读）。
 */
import { getDb } from '@/lib/db';

export interface GameRunRow {
  id: string;
  childId: number;
  gameId: string;
  level: number;
  seed: number;
  status: string;
  score: number;
  gained: number;
  actions: string | null;
  /** 服务端时钟口径的已用秒数（strftime('%s','now') - started_at），用于时间奖励重放 */
  elapsedSeconds: number;
}

export async function createGameRun(input: {
  id: string;
  childId: number;
  gameId: string;
  level: number;
  seed: number;
}): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO game_runs (id, child_id, game_id, level, seed) VALUES (?, ?, ?, ?, ?)',
    args: [input.id, input.childId, input.gameId, input.level, input.seed],
  });
}

export async function getGameRun(id: string): Promise<GameRunRow | null> {
  const res = await getDb().execute({
    sql: `SELECT id, child_id, game_id, level, seed, status, score, gained, actions,
            CAST(strftime('%s', 'now') - strftime('%s', started_at) AS INTEGER) AS elapsed
          FROM game_runs WHERE id = ?`,
    args: [id],
  });
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: String(r.id),
    childId: Number(r.child_id),
    gameId: String(r.game_id),
    level: Number(r.level),
    seed: Number(r.seed),
    status: String(r.status),
    score: Number(r.score ?? 0),
    gained: Number(r.gained ?? 0),
    actions: r.actions === null || r.actions === undefined ? null : String(r.actions),
    elapsedSeconds: Math.max(0, Number(r.elapsed ?? 0)),
  };
}

/** active → settled 的原子跃迁；返回 false = 这局已经结算过（调用方重读存档）。 */
export async function settleGameRun(
  id: string,
  result: { score: number; gained: number; actions: unknown[] }
): Promise<boolean> {
  const res = await getDb().execute({
    sql: `UPDATE game_runs SET status = 'settled', score = ?, gained = ?, actions = ?, settled_at = datetime('now')
          WHERE id = ? AND status = 'active'`,
    args: [result.score, result.gained, JSON.stringify(result.actions), id],
  });
  return Number(res.rowsAffected ?? 0) > 0;
}
/** 往 active 对局追加/更新作答流水（错题闯关逐题记流水用；已结算的对局不写，返回 false）。 */
export async function updateGameRunActions(id: string, actions: unknown[]): Promise<boolean> {
  const res = await getDb().execute({
    sql: `UPDATE game_runs SET actions = ? WHERE id = ? AND status = 'active'`,
    args: [JSON.stringify(actions), id],
  });
  return Number(res.rowsAffected ?? 0) > 0;
}
/**
 * 家长端战绩用的已结算对局事实集（最近 days 天，按开始时间倒序）。
 *
 * 只取聚合需要的 5 个字段：家长看板不需要 actions 流水（可能是几十 KB 的 JSON），
 * 也不需要 seed / gained。窗口用本地日比较由上层（game-report 纯函数）负责，
 * 这里 SQL 只按 started_at 粗筛，多取一天不影响结果（上层按 day 再判）。
 */
export interface GameRunFactRow {
  gameId: string;
  level: number;
  score: number;
  day: string;
  startedAt: string;
}
/**
 * 跨设备进度的真相来源：每个游戏一生的局数 / 最高分 / 最高档位。
 *
 * 客户端 localStorage 只当缓存用（首帧、离线），真账在这里 ——
 * 换浏览器、换手机、清缓存后，冒险地图的星星与解锁不应该全灭。
 * 聚合口径与 game-report（家长看板）同表同条件（settled 且本娃），
 * 保证「孩子看到的星」和「家长看到的星」出自同一份数据。
 */
export interface GameStatSummary {
  best: number;
  plays: number;
  level: number;
}

export async function getGameStats(childId: number): Promise<Record<string, GameStatSummary>> {
  const res = await getDb().execute({
    sql: `SELECT game_id, COUNT(*) AS plays, MAX(score) AS best, MAX(level) AS lv
          FROM game_runs
          WHERE child_id = ? AND status = 'settled'
          GROUP BY game_id`,
    args: [childId],
  });
  const out: Record<string, GameStatSummary> = {};
  for (const r of res.rows) {
    const id = String(r.game_id);
    const plays = Number(r.plays ?? 0);
    const best = Number(r.best ?? 0);
    const level = Number(r.lv ?? 1);
    out[id] = {
      best: Number.isFinite(best) && best > 0 ? best : 0,
      plays: Number.isFinite(plays) && plays > 0 ? plays : 0,
      level: Number.isFinite(level) && level >= 1 ? level : 1,
    };
  }
  return out;
}

/**
 * 每个游戏最近 perGame 局的得分（旧→新）—— 结算页「最近五次成绩」的服务端底账。
 *
 * 这一项原先只写 localStorage，换设备后复盘条是空的。台账里本来就有每一局，
 * 用窗口函数取每组的最后 N 条即可，不需要额外存储。
 */
export async function getRecentScores(
  childId: number,
  perGame = 5
): Promise<Record<string, number[]>> {
  const cap = Math.max(1, Math.min(10, Math.trunc(perGame)));
  const res = await getDb().execute({
    sql: `SELECT game_id, score FROM (
            SELECT game_id, score,
                   ROW_NUMBER() OVER (
                     PARTITION BY game_id ORDER BY started_at DESC, settled_at DESC
                   ) AS rn
            FROM game_runs
            WHERE child_id = ? AND status = 'settled'
          ) WHERE rn <= ?
          ORDER BY game_id, rn DESC`,
    args: [childId, cap],
  });
  const out: Record<string, number[]> = {};
  for (const r of res.rows) {
    const id = String(r.game_id);
    const score = Number(r.score ?? 0);
    const list = out[id] ?? [];
    list.push(Number.isFinite(score) ? Math.round(score) : 0);
    out[id] = list;
  }
  return out;
}

/** 台账按游戏聚合的默契基数：每局 10 + min(300, 得分)，与 bondXpForScore 同口径。 */
export interface GameBondTotal {
  gameId: string;
  xp: number;
  plays: number;
}

export async function getBondTotals(childId: number): Promise<GameBondTotal[]> {
  const res = await getDb().execute({
    sql: `SELECT game_id, COUNT(*) AS plays,
            SUM(10 + MIN(300, MAX(0, CAST(ROUND(score) AS INTEGER)))) AS xp
          FROM game_runs
          WHERE child_id = ? AND status = 'settled'
          GROUP BY game_id`,
    args: [childId],
  });
  return res.rows.map((r) => ({
    gameId: String(r.game_id),
    xp: Math.max(0, Number(r.xp ?? 0) || 0),
    plays: Math.max(0, Number(r.plays ?? 0) || 0),
  }));
}

export async function getGameRunFacts(
  childId: number,
  days: number,
  limit = 500
): Promise<GameRunFactRow[]> {
  const span = Math.max(1, Math.trunc(days));
  const cap = Math.max(1, Math.min(2000, Math.trunc(limit)));
  const res = await getDb().execute({
    sql: `SELECT game_id, level, score,
            DATE(started_at, 'localtime') AS day, started_at
          FROM game_runs
          WHERE child_id = ? AND status = 'settled'
            AND started_at >= datetime('now', ?)
          ORDER BY started_at DESC
          LIMIT ?`,
    args: [childId, `-${span} days`, cap],
  });
  return res.rows.map((r) => ({
    gameId: String(r.game_id),
    level: Number(r.level ?? 1),
    score: Number(r.score ?? 0),
    day: String(r.day ?? ''),
    startedAt: String(r.started_at ?? ''),
  }));
}
