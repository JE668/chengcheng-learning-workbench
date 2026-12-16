/**
 * 客户端当前局的「服务端台账」句柄：种子来自服务端，作答事件逐条记进 transcript，
 * 结束时把整份 transcript 交给 POST /api/games/run/finish 由服务端重放判分。
 *
 * 没有 active run（组件单测直接挂载 / 离线 / 懒加载兜底）时：getGameSeed 退回
 * ?seed= 或时间种子，recordGameAction 变成 no-op —— 玩法与 UI 完全一致。
 */
import { seedFromUrl } from '@/lib/ga-engine';

export interface ActiveGameRun {
  runId: string;
  gameId: string;
  seed: number;
  level: number;
}

let active: ActiveGameRun | null = null;
let actions: unknown[] = [];

export function beginGameRun(run: ActiveGameRun): void {
  active = run;
  actions = [];
}

export function endGameRun(): void {
  active = null;
  actions = [];
}

export function getActiveGameRun(): ActiveGameRun | null {
  return active;
}

/** 当前局的服务端种子；没有匹配的活动对局时退回 URL ?seed=（供确定性复现/单测）。 */
export function getGameSeed(gameId: string): number | undefined {
  if (active && active.gameId === gameId) return active.seed;
  return seedFromUrl() ?? undefined;
}

/** 记一次作答事件（只有存在活动对局时才留痕）。 */
export function recordGameAction(action: unknown): void {
  if (active) actions.push(action);
}

export function getGameActions(): unknown[] {
  return actions;
}

/** 仅测试用：清空模块态。 */
export function resetGameRunForTests(): void {
  active = null;
  actions = [];
}
