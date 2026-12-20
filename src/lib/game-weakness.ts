'use client';

// 薄弱画像：把「玩过几局 / 最高多少分 / 现在几档 / 最近五次」压成一张热力图。
//
// 只用一个分数（0 = 很稳，100 = 很该补）驱动颜色，理由文字由同一个分数反推，
// 这样色块和文案不会互相打架。数据全部来自已有的 localStorage（game-difficulty + ga-engine），
// 不新增任何上报。

export type WeakBand = 'untried' | 'strong' | 'ok' | 'weak' | 'veryWeak';

export interface WeakInput {
  gameId: string;
  title: string;
  subject: string;
  /** 历史最高分，0 = 还没通关 */
  best: number;
  plays: number;
  /** 当前档位（1 起） */
  level: number;
  /** 最近五次成绩，旧 → 新 */
  recent: number[];
  /** 最近一局复盘里最常错的题型（没有就不传） */
  weakTag?: string;
}

export interface WeakRow extends WeakInput {
  /** 0 = 很稳，100 = 很该补 */
  score: number;
  band: WeakBand;
  /** 最近几次的平均分（没记录时为 0） */
  recentAvg: number;
  /** 一句可执行的建议 */
  reason: string;
}

export const WEAK_LABEL: Record<WeakBand, string> = {
  untried: '没开过',
  strong: '很稳',
  ok: '还行',
  weak: '要补',
  veryWeak: '很该补',
};

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

/**
 * 算一关的薄弱分。
 * - 稳定性（最近平均 / 最高分）占 50 分：打不出自己的最好成绩，说明这一档还没坐稳；
 * - 档位差距占 32 分：三档满档时，停在 1 档扣满、2 档扣一半；
 * - 最近在往下走再加 8 分。
 */
export function weaknessOf(input: WeakInput): WeakRow {
  const recentAvg = mean(input.recent);
  if (input.plays <= 0) {
    return { ...input, score: 0, band: 'untried', recentAvg, reason: '还没开过，先玩一局试试。' };
  }
  const stability = input.best > 0 && recentAvg > 0 ? clamp(recentAvg / input.best, 0, 1) : 0.6;
  const levelGap = clamp(3 - input.level, 0, 2) * 16;
  const falling =
    input.recent.length >= 2 &&
    input.recent[input.recent.length - 1] < input.recent[input.recent.length - 2]
      ? 8
      : 0;
  const score = Math.round(clamp((1 - stability) * 50 + levelGap + falling, 0, 100));
  const pct = input.best > 0 ? Math.round(stability * 100) : 0;
  let band: WeakBand;
  let reason: string;
  if (score >= 65) {
    band = 'veryWeak';
    reason =
      input.best > 0
        ? `最近平均 ${recentAvg} 分，只有最高分的 ${pct}%；回第 ${Math.max(1, input.level - 1)} 档重新找节奏。`
        : `玩了 ${input.plays} 局还没打通，回第 1 档多练两局。`;
  } else if (score >= 45) {
    band = 'weak';
    reason = `第 ${input.level} 档还没坐稳（最近平均 ${recentAvg} 分 / 最高 ${input.best} 分），多练两局。`;
  } else if (score >= 25) {
    band = 'ok';
    reason = `能打到最高分的 ${pct}%，再稳一点就能升档。`;
  } else {
    band = 'strong';
    reason = `最近平均 ${recentAvg} 分，很稳，可以试试更高一档。`;
  }
  if (falling) reason = reason + '最近两次在往下走。';
  return { ...input, score, band, recentAvg, reason };
}

/** 最该补的三关（只算玩过的），分数高的在前；同分按局数多的在前 */
export function rankWeak(rows: WeakRow[], limit = 3): WeakRow[] {
  return rows
    .filter((r) => r.band !== 'untried')
    .slice()
    .sort((a, b) => b.score - a.score || b.plays - a.plays || (a.gameId < b.gameId ? -1 : 1))
    .slice(0, limit);
}

/**
 * 每个学科最该补的一关：薄弱分最高，同分按局数多、再按 gameId 小的在前。
 * 整科都没玩过时大家同分，稳定地落到该科 id 最小的那一关。
 */
export function weakestBySubject(rows: WeakRow[]): Record<string, WeakRow> {
  const out: Record<string, WeakRow> = {};
  for (const r of rows) {
    const cur = out[r.subject];
    if (
      !cur ||
      r.score > cur.score ||
      (r.score === cur.score &&
        (r.plays > cur.plays || (r.plays === cur.plays && r.gameId < cur.gameId)))
    ) {
      out[r.subject] = r;
    }
  }
  return out;
}

/** 按学科分组的顺序：语文 → 数学 → 英语 → 科学 → 专注 → 其他 */
export const WEAK_SUBJECT_ORDER = ['语文', '数学', '英语', '科学', '专注'];

export function groupBySubject<T extends { subject: string }>(
  rows: T[]
): { subject: string; rows: T[] }[] {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(r.subject);
    if (list) list.push(r);
    else map.set(r.subject, [r]);
  }
  const order = [
    ...WEAK_SUBJECT_ORDER,
    ...[...map.keys()].filter((k) => !WEAK_SUBJECT_ORDER.includes(k)),
  ];
  return order.filter((s) => map.has(s)).map((s) => ({ subject: s, rows: map.get(s) as T[] }));
}
