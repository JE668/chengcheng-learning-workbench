/**
 * 🗂️ 拼音闯关进度存储（localStorage，单设备一份）。
 *
 * 只存「练过什么、错在哪、几天做完」，不存录音：录音体积大且涉及孩子声音，
 * 留在内存里当场回放，刷新即丢（家长若需要可另开录音功能）。
 */
import { addDays, dateStr, mondayOf } from '@/lib/date';
import type { Paper } from './data';

export const STORAGE_KEY = 'cc:pq:v1';
const MAX_RUNS = 60;

export interface RunRecord {
  /** 本地日 YYYY-MM-DD */
  date: string;
  paperId: string;
  /** paper | ear | spell | sentence | boss | mock */
  mode: RunMode;
  score: number;
  stars: 0 | 1 | 2 | 3;
  /** 答对/总题数（BOSS 与整卷才有意义） */
  correct: number;
  total: number;
}

export type RunMode = 'paper' | 'ear' | 'spell' | 'sentence' | 'boss' | 'mock';

export interface MistakeStat {
  /** 对立对 key，如 b-d / an-ang */
  pair: string;
  /** 孩子实际听到的卡面（用来显示「把 b 听成 d」） */
  shown: string;
  /** 正确卡面 */
  answer: string;
  count: number;
  last: string;
}

export interface PqProgress {
  runs: RunRecord[];
  mistakes: Record<string, MistakeStat>;
}

export function emptyProgress(): PqProgress {
  return { runs: [], mistakes: {} };
}

/** 追加一次成绩（保留最近 60 次，供「最近五次」与周历使用）。 */
export function mergeRun(progress: PqProgress, run: RunRecord): PqProgress {
  const runs = [...progress.runs, run].slice(-MAX_RUNS);
  return { ...progress, runs };
}

/** 记一次听错：同一天同一对只累计次数（孩子一天错 5 次仍是 5 次，不重复建条目）。 */
export function bumpMistake(
  progress: PqProgress,
  input: { pair: string; shown: string; answer: string; date: string }
): PqProgress {
  const id = input.pair + '>' + input.shown;
  const prev = progress.mistakes[id];
  const next: MistakeStat = {
    pair: input.pair,
    shown: input.shown,
    answer: input.answer,
    count: (prev?.count ?? 0) + 1,
    last: input.date,
  };
  return { ...progress, mistakes: { ...progress.mistakes, [id]: next } };
}

/** 最该练的几组对立对（错得多的在前）。 */
export function weakPairs(progress: PqProgress, limit = 4): MistakeStat[] {
  return Object.values(progress.mistakes)
    .filter((m) => m.count > 0)
    .sort((a, b) => b.count - a.count || a.pair.localeCompare(b.pair))
    .slice(0, limit);
}

/** 某一卷在某天是否练过（任一模式都算）。 */
export function paperDoneOn(progress: PqProgress, paperId: string, date: string): boolean {
  return progress.runs.some((r) => r.paperId === paperId && r.date === date);
}

/** 本周（周一起）已练的天数集合。 */
export function weekPracticeDays(progress: PqProgress, today = new Date()): string[] {
  const monday = dateStr(mondayOf(today));
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    if (progress.runs.some((r) => r.date === day)) days.push(day);
  }
  return days;
}

/** 截至今天的连续练习天数（今天没练则从昨天往前数）。 */
export function practiceStreak(progress: PqProgress, today = new Date()): number {
  const dates = new Set(progress.runs.map((r) => r.date));
  let cursor = dateStr(today);
  if (!dates.has(cursor)) cursor = addDays(cursor, -1);
  let n = 0;
  while (dates.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** 某卷最近五次成绩（旧→新），结算页展示用。 */
export function recentForPaper(progress: PqProgress, paperId: string, limit = 5): number[] {
  return progress.runs
    .filter((r) => r.paperId === paperId)
    .slice(-limit)
    .map((r) => r.score);
}

// ---------------------------------------------------------------------------
// localStorage 读写（任何异常都退化成空进度，不影响练习）
// ---------------------------------------------------------------------------

export function loadProgress(): PqProgress {
  if (typeof window === 'undefined') return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<PqProgress>;
    const runs = Array.isArray(parsed.runs) ? parsed.runs.filter(isRun) : [];
    const mistakes: Record<string, MistakeStat> = {};
    if (parsed.mistakes && typeof parsed.mistakes === 'object') {
      for (const [k, v] of Object.entries(parsed.mistakes)) {
        if (v && typeof v === 'object' && typeof (v as MistakeStat).count === 'number') {
          mistakes[k] = v as MistakeStat;
        }
      }
    }
    return { runs: runs.slice(-MAX_RUNS), mistakes };
  } catch {
    return emptyProgress();
  }
}

function isRun(v: unknown): v is RunRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as RunRecord;
  return typeof r.date === 'string' && typeof r.paperId === 'string' && Number.isFinite(r.score);
}

export function saveProgress(progress: PqProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* 隐私模式/配额满：练习仍可继续，只是不落盘 */
  }
}

export function clearProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 忽略 */
  }
}

// ---------------------------------------------------------------------------
// 一周编排
// ---------------------------------------------------------------------------

export type PlanKind = 'paper' | 'boss' | 'mock' | 'review';

export interface PlanDay {
  /** 0=周一 … 6=周日 */
  index: number;
  label: string;
  kind: PlanKind;
  paperId: string;
  focus: string;
  minutes: number;
}

const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

/**
 * 一周集训：五卷各一天 → 周六全真模拟 → 周日只复习错音 + 连读。
 * 顺序按卷号走，因为五卷的难点是递进的（先 b/d，再平翘舌，最后 ü/ün）。
 */
export function weekPlan(): PlanDay[] {
  const papers = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const focuses = [
    'b—d / p—q，先分清送气',
    'm—n / f—h，前后鼻音入门',
    'z—zh / c—ch，平翘舌主战场',
    's—sh / j—q，ian—iang 拉长听',
    'n—l / g—k，ü 与 üe 收尾',
  ];
  const days: PlanDay[] = papers.map((paperId, i) => ({
    index: i,
    label: DAY_LABELS[i],
    kind: 'paper',
    paperId,
    focus: focuses[i],
    minutes: 10,
  }));
  days.push({
    index: 5,
    label: DAY_LABELS[5],
    kind: 'mock',
    paperId: 'p1',
    focus: '全真模拟：按 40/40/20 走一遍',
    minutes: 15,
  });
  days.push({
    index: 6,
    label: DAY_LABELS[6],
    kind: 'review',
    paperId: 'p1',
    focus: '只练错音 + 五句连读',
    minutes: 8,
  });
  return days;
}

/** 周一=0 … 周日=6。 */
export function planIndexFor(date = new Date()): number {
  return (date.getDay() + 6) % 7;
}

export function todayPlan(date = new Date()): PlanDay {
  return weekPlan()[planIndexFor(date)];
}

/** 按卷号取卷（页面渲染用，避免在组件里重复 find）。 */
export function paperForPlan(day: PlanDay, papers: Paper[]): Paper {
  return papers.find((p) => p.id === day.paperId) ?? papers[0];
}

// ---------------------------------------------------------------------------
// 进度仓库（useSyncExternalStore 数据源）
// ---------------------------------------------------------------------------

/** 服务端与首帧共用的空快照：必须稳定引用，否则 useSyncExternalStore 会死循环。 */
const EMPTY: PqProgress = { runs: [], mistakes: {} };
let snapshot: PqProgress = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

/**
 * 订阅进度。首次订阅时才读 localStorage —— 这样首帧（含 SSR）永远是空进度，
 * 不会出现「服务端没记录、客户端有记录」的 hydration mismatch，也不用在 effect 里 setState。
 */
export function subscribeProgress(listener: () => void): () => void {
  listeners.add(listener);
  if (!hydrated) {
    hydrated = true;
    snapshot = loadProgress();
    listener();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function getProgressSnapshot(): PqProgress {
  return snapshot;
}

export function getProgressServerSnapshot(): PqProgress {
  return EMPTY;
}

function commit(next: PqProgress) {
  snapshot = next;
  saveProgress(next);
  for (const listener of listeners) listener();
}

export function recordRun(run: RunRecord): void {
  commit(mergeRun(snapshot, run));
}

export function recordMistake(input: {
  pair: string;
  shown: string;
  answer: string;
  date: string;
}): void {
  commit(bumpMistake(snapshot, input));
}

export function resetProgress(): void {
  clearProgress();
  commit(emptyProgress());
}
