// 🎯 练习局的成绩留痕：同一个游戏、同一类题型练了几次、每次对几题。
//
// 为什么单独一张表：`cc:gaTagMiss:v1` 只记错题（谁错了、错几次），回答不了
// 「这一类上次对了几题」；`cc:gaRecap:v1:<id>` 每局被下一局覆盖，也没有历史。
// 这里只存练习局（不计分的那种），键前缀 `cc:gaFocusStat:v1`。

export interface FocusRun {
  gameId: string;
  tag: string;
  correct: number;
  total: number;
  at: number;
}

export const FOCUS_STAT_KEY = 'cc:gaFocusStat:v1';
/** 只留最近 200 条：一个孩子一学期也练不到这么多 */
const LIMIT = 200;

function read(): FocusRun[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FOCUS_STAT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is FocusRun =>
        !!x &&
        typeof (x as FocusRun).gameId === 'string' &&
        typeof (x as FocusRun).tag === 'string' &&
        Number.isFinite((x as FocusRun).correct) &&
        Number.isFinite((x as FocusRun).total) &&
        Number.isFinite((x as FocusRun).at)
    );
  } catch {
    return [];
  }
}

function write(rows: FocusRun[]) {
  try {
    window.localStorage.setItem(FOCUS_STAT_KEY, JSON.stringify(rows.slice(-LIMIT)));
  } catch {}
}

/** 记一次练习局；total 为 0（一题没答）时不落账，免得把成绩拉低。 */
export function recordFocusRun(
  gameId: string,
  tag: string,
  correct: number,
  total: number,
  now = Date.now()
): FocusRun | null {
  if (!gameId || !tag || !Number.isFinite(correct) || !Number.isFinite(total) || total <= 0)
    return null;
  const row: FocusRun = {
    gameId,
    tag,
    correct: Math.max(0, Math.min(total, Math.round(correct))),
    total: Math.round(total),
    at: now,
  };
  write([...read(), row]);
  return row;
}

/** 这一类上一次练到几题（没有就是 null） */
export function lastFocusRun(gameId: string, tag: string): FocusRun | null {
  const rows = read().filter((r) => r.gameId === gameId && r.tag === tag);
  if (rows.length === 0) return null;
  return rows.reduce((best, r) => (r.at >= best.at ? r : best));
}

/** 这一类最近 N 次练习（旧 → 新），给折线图用 */
export function recentFocusRuns(gameId: string, tag: string, limit = 5): FocusRun[] {
  const n = Math.max(0, Math.floor(limit));
  if (n === 0) return [];
  return read()
    .filter((r) => r.gameId === gameId && r.tag === tag)
    .sort((a, b) => a.at - b.at)
    .slice(-n);
}

/** 这一类一共练过几次 */
export function focusRunCount(gameId: string, tag: string): number {
  return read().filter((r) => r.gameId === gameId && r.tag === tag).length;
}

/**
 * 这一局的目标答对题数：上次对 x 题 → 目标「多两题」和「总题数 75%」里较大的那个，
 * 不超过总题数；上次已经满分就保持满分（不再往下压）。第一次练（没有历史）返回 0。
 */
export function focusGoal(prev: FocusRun | null, total: number): number {
  if (!prev || total <= 0) return 0;
  if (prev.correct >= prev.total) return Math.min(total, prev.total);
  return Math.min(total, Math.max(prev.correct + 2, Math.ceil(total * 0.75)));
}

/** 结算页那一句话：第一次练 / 比上次多 / 和上次一样 / 退步，四种说法 */
export function focusLine(
  tag: string,
  prev: FocusRun | null,
  correct: number,
  total: number
): string {
  const head = '练习局 · 只练「' + tag + '」';
  if (total <= 0) return head + '，这一局没答完';
  const now = '这次 ' + correct + '/' + total;
  if (!prev) return head + ' · ' + now + '（第一次练这一类）';
  const goal = focusGoal(prev, total);
  const was = '上次 ' + prev.correct + '/' + prev.total;
  if (correct >= total) return head + ' · ' + now + '，全对了！';
  if (correct > prev.correct)
    return head + ' · ' + now + '，比' + was + ' 多 ' + (correct - prev.correct) + ' 题';
  if (correct === prev.correct)
    return head + ' · ' + now + '，和' + was + '一样，目标 ' + goal + '/' + total;
  return head + ' · ' + now + '，' + was + '，先稳住 ' + goal + '/' + total;
}
