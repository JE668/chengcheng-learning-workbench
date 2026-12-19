/**
 * 结算页「复盘条」：把最近几次成绩读成一句人话。
 *
 * 为什么要单独一个纯函数：GameShell 只负责画，判断「比上次涨了没」这种口径
 * 必须能被单测钉住（最近五次里含本次、旧→新排序、空表不炸）。
 */

export type ScoreDirection = 'up' | 'down' | 'same' | 'first';

export interface ScoreTrend {
  /** 这一局之前玩过几次（不含本次） */
  played: number;
  /** 上一次的分数；第一次玩为 null */
  prev: number | null;
  /** 本次 - 上次；第一次玩为 null */
  delta: number | null;
  direction: ScoreDirection;
  /** 含本次在内的最高分 */
  best: number;
  /** 含本次在内的平均分（四舍五入） */
  avg: number;
  /** 一句话总结，直接显示在结算页 */
  summary: string;
}

function tidy(list: readonly number[]): number[] {
  return list
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.trunc(n))
    .map((n) => (n < 0 ? 0 : n));
}

/**
 * @param recent 旧 → 新排列的最近几次成绩；若末尾不是本次分数会自动补上
 * @param score 本次得分
 */
export function buildScoreTrend(recent: readonly number[], score: number): ScoreTrend {
  const list = tidy(recent);
  const cur = Number.isFinite(score) ? Math.max(0, Math.trunc(score)) : 0;
  const all = list.length && list[list.length - 1] === cur ? list : [...list, cur];
  const prev = all.length > 1 ? all[all.length - 2] : null;
  const delta = prev === null ? null : cur - prev;
  const direction: ScoreDirection =
    delta === null ? 'first' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
  const best = Math.max(...all);
  const avg = Math.round(all.reduce((a, b) => a + b, 0) / all.length);
  const head =
    direction === 'first'
      ? '第一次挑战'
      : direction === 'up'
        ? '比上次 +' + delta
        : direction === 'down'
          ? '比上次 ' + delta
          : '和上次一样';
  return {
    played: all.length - 1,
    prev,
    delta,
    direction,
    best,
    avg,
    summary: head + ' · 近 ' + all.length + ' 次平均 ' + avg + ' 分 · 最高 ' + best + ' 分',
  };
}
