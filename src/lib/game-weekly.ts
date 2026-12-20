// 📅 本周正确率周报：最近 7 天闯了几局、答对多少题、正确率比前 7 天涨没涨。
//
// 为什么单开一张表：`cc:gaRecent:v1:<id>` 只有分数、没有答对/答错题数；
// `cc:gaTagMiss:v1` 只记错的；`cc:gaRecap:v1:<id>` 每局被下一局覆盖。
// 这里每局结算落一条 { gameId, at, correct, total, score }，整表最多 400 条。

export interface RunLogEntry {
  gameId: string;
  at: number;
  correct: number;
  total: number;
  score: number;
}

export const RUN_LOG_KEY = 'cc:gaRunLog:v1';
const RUN_LOG_LIMIT = 400;
export const WEEK_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

/** 学科固定顺序，和成长册的科目条一致 */
export const SUBJECT_ORDER = ['语文', '数学', '英语', '科学', '专注'];

function readLog(): RunLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RUN_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is RunLogEntry => {
      if (!x || typeof x !== 'object') return false;
      const e = x as Record<string, unknown>;
      return (
        typeof e.gameId === 'string' &&
        typeof e.at === 'number' &&
        Number.isFinite(e.at) &&
        typeof e.correct === 'number' &&
        typeof e.total === 'number' &&
        typeof e.score === 'number'
      );
    });
  } catch {
    return [];
  }
}

/** 一局闯关结算时调用；一题都没答（total<=0）不落账。 */
export function recordRunLog(
  gameId: string,
  correct: number,
  total: number,
  score: number,
  now = Date.now()
): RunLogEntry | null {
  if (!gameId || !Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return null;
  const t = Math.round(total);
  const entry: RunLogEntry = {
    gameId,
    at: now,
    correct: Math.max(0, Math.min(t, Math.round(correct))),
    total: t,
    score: Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0,
  };
  const rows = readLog();
  rows.push(entry);
  try {
    window.localStorage.setItem(RUN_LOG_KEY, JSON.stringify(rows.slice(-RUN_LOG_LIMIT)));
  } catch {
    // 存不进去也不影响这一局
  }
  return entry;
}

/** 全部闯关流水（旧 → 新） */
export function readRunLog(): RunLogEntry[] {
  return readLog();
}

export interface WeeklySubjectRow {
  name: string;
  runs: number;
  total: number;
  accuracy: number | null;
}

export interface WeeklyReport {
  /** 这周（最近 7 天）闯了几局 */
  runs: number;
  /** 这周有几天练过 */
  days: number;
  total: number;
  correct: number;
  /** 0–100 取整；没有答题为 null */
  accuracy: number | null;
  /** 前 7 天的正确率；没有记录为 null */
  prevAccuracy: number | null;
  /** 正确率比前 7 天涨跌几个百分点（先各自取整再相减） */
  delta: number | null;
  subjects: WeeklySubjectRow[];
  /** 本周正确率比前 7 天提升最多的游戏 */
  bestGame: { gameId: string; accuracy: number; delta: number } | null;
  /** 本周正确率最低（至少答了 3 题）的游戏 */
  weakestGame: { gameId: string; accuracy: number } | null;
}

interface Bucket {
  runs: number;
  total: number;
  correct: number;
}

function bucketOf(): Bucket {
  return { runs: 0, total: 0, correct: 0 };
}

function add(b: Bucket, r: { correct: number; total: number }): void {
  b.runs += 1;
  b.total += r.total;
  b.correct += r.correct;
}

function pct(b: Bucket | undefined): number | null {
  if (!b || b.total <= 0) return null;
  return Math.round((b.correct / b.total) * 100);
}

function dayKey(at: number): string {
  const d = new Date(at);
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

/** 最近 7 天（含今天）的正确率周报，并对比前 7 天。 */
export function weeklyReport(
  now = Date.now(),
  subjectOf?: (gameId: string) => string | undefined
): WeeklyReport {
  const rows = readLog();
  const start = now - WEEK_DAYS * DAY_MS;
  const prevStart = start - WEEK_DAYS * DAY_MS;
  const inCur = rows.filter((r) => r.at > start && r.at <= now);
  const inPrev = rows.filter((r) => r.at > prevStart && r.at <= start);

  const cur = bucketOf();
  for (const r of inCur) add(cur, r);
  const prev = bucketOf();
  for (const r of inPrev) add(prev, r);
  const accuracy = pct(cur);
  const prevAccuracy = pct(prev);
  const delta = accuracy !== null && prevAccuracy !== null ? accuracy - prevAccuracy : null;
  const days = new Set(inCur.map((r) => dayKey(r.at))).size;

  const bySubject = new Map<string, Bucket>();
  const curGame = new Map<string, Bucket>();
  const prevGame = new Map<string, Bucket>();
  for (const r of inCur) {
    const name = subjectOf?.(r.gameId);
    if (name) {
      const b = bySubject.get(name) ?? bucketOf();
      add(b, r);
      bySubject.set(name, b);
    }
    const g = curGame.get(r.gameId) ?? bucketOf();
    add(g, r);
    curGame.set(r.gameId, g);
  }
  for (const r of inPrev) {
    const g = prevGame.get(r.gameId) ?? bucketOf();
    add(g, r);
    prevGame.set(r.gameId, g);
  }

  const subjects: WeeklySubjectRow[] = SUBJECT_ORDER.filter((n) => bySubject.has(n)).map((n) => {
    const b = bySubject.get(n) as Bucket;
    return { name: n, runs: b.runs, total: b.total, accuracy: pct(b) };
  });

  let bestGame: WeeklyReport['bestGame'] = null;
  for (const [gameId, b] of curGame) {
    const p = pct(prevGame.get(gameId));
    const c = pct(b);
    if (p === null || c === null) continue;
    const d = c - p;
    if (d <= 0) continue;
    if (!bestGame || d > bestGame.delta || (d === bestGame.delta && gameId < bestGame.gameId)) {
      bestGame = { gameId, accuracy: c, delta: d };
    }
  }

  let weakestGame: WeeklyReport['weakestGame'] = null;
  let weakestTotal = -1;
  for (const [gameId, b] of curGame) {
    if (b.total < 3) continue;
    const c = pct(b);
    if (c === null) continue;
    const better =
      !weakestGame ||
      c < weakestGame.accuracy ||
      (c === weakestGame.accuracy &&
        (b.total > weakestTotal || (b.total === weakestTotal && gameId < weakestGame.gameId)));
    if (better) {
      weakestGame = { gameId, accuracy: c };
      weakestTotal = b.total;
    }
  }

  return {
    runs: cur.runs,
    days,
    total: cur.total,
    correct: cur.correct,
    accuracy,
    prevAccuracy,
    delta,
    subjects,
    bestGame,
    weakestGame,
  };
}
