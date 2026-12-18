/**
 * 非闯关模块（听儿歌、认字卡、指读、听写……）的里程碑上报规则。
 *
 * ## 为什么要有这一层
 * 这些模块是**开放式练习**：没有固定题量，也就没有服务端题库可重放。
 * 过去它们直接 `POST /api/module-progress {stars: 3}`，等于让孩子端自己决定星数 ——
 * 一次请求就能把任意模块刷成满星。
 *
 * 现在统一走 `/api/module-progress/milestone`：客户端仍然报告「这一轮我值几星」，
 * 但服务端会用下面这组规则**钳制**再落库：
 *   1. 星级只能 0~3（超出直接截断，不报错——孩子端不该看到 400）；
 *   2. 单次上报最多比历史最佳高 1 星（爬坡，不能一步登天）；
 *   3. 进度证据（correct/total）必须自洽：都是整数、total 1~200、0 ≤ correct ≤ total。
 *
 * 规则全部是纯函数，客户端也 import 同一份做乐观更新 —— 两端口径永远一致。
 */

export const MILESTONE_MAX_STARS = 3;
/** 单次上报最多比历史最佳高几星 */
export const MILESTONE_MAX_GAIN_PER_REPORT = 1;
/** 进度证据里 total 的上限（防超大数值绕过校验） */
export const MILESTONE_MAX_TOTAL = 200;

export interface MilestoneEvidence {
  /** 这一轮做对了多少（题 / 组 / 字 / 连对次数） */
  correct: number;
  /** 这一轮一共多少（总题数 / 目标数） */
  total: number;
}

/**
 * 把输入规整成 0~3 的整数星；无法理解时返回 null（调用方据此 400）。
 * 只接受 number 或数字字符串：`null` / `''` / 布尔值 / 数组都不算数字，
 * 否则 Number(null)===0 会把「没传 stars」误判成合法 0 星。
 */
export function normalizeMilestoneStars(raw: unknown): number | null {
  let n: number;
  if (typeof raw === 'number') n = raw;
  else if (typeof raw === 'string' && raw.trim() !== '') n = Number(raw);
  else return null;
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(MILESTONE_MAX_STARS, Math.round(n)));
}

/** 进度证据是否自洽（可选字段：都不给也算合法）。 */
export function isValidMilestoneEvidence(correct: unknown, total: unknown): boolean {
  if (correct === undefined && total === undefined) return true;
  // 必须是真数字：'3' 这种字符串在 JSON 里能被 typeof 检查出来，直接拒
  if (typeof correct !== 'number' || typeof total !== 'number') return false;
  const c = correct;
  const t = total;
  if (!Number.isInteger(c) || !Number.isInteger(t)) return false;
  if (t < 1 || t > MILESTONE_MAX_TOTAL) return false;
  return c >= 0 && c <= t;
}

/**
 * 服务端钳制：本次请求的星数最多到 `历史最佳 + 1`。
 * 这样「一次上报直接 3 星」的注入失效，而正常练习（每轮多半只涨一星）不受影响。
 */
export function clampMilestoneStars(requested: number, best: number): number {
  const want = Math.max(0, Math.min(MILESTONE_MAX_STARS, Math.round(requested)));
  const floor = Math.max(0, Math.min(MILESTONE_MAX_STARS, Math.round(best)));
  const cap = Math.min(MILESTONE_MAX_STARS, floor + MILESTONE_MAX_GAIN_PER_REPORT);
  return Math.min(want, cap);
}

/** 上报是否会被钳制（用于给客户端回一个 `clamped` 标记，便于埋点/排查）。 */
export function isMilestoneClamped(requested: number, applied: number): boolean {
  return normalizeMilestoneStars(requested) !== applied;
}
