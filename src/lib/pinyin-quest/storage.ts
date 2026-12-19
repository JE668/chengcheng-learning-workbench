/**
 * 🗂️ 拼音闯关进度存储（localStorage，单设备一份）。
 *
 * 只存「闯过哪几关、错在哪」，不存录音：录音体积大且涉及孩子声音，
 * 留在内存里当场回放，刷新即丢（家长若需要可另开录音功能）。
 *
 * GA 改造后这里不再有「一周编排」（周一练卷一、周六模拟考那套）：
 * 关卡是否解锁由 `@/lib/pinyin-quest/quest` 从成绩台账推出来，
 * 台账只负责「记一次成绩、记一次听错」。
 */
export const STORAGE_KEY = 'cc:pq:v1';
const MAX_RUNS = 60;

export interface RunRecord {
  /** 记录当天的本地日 YYYY-MM-DD（只用于显示与排序，不参与解锁） */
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

/** 追加一次成绩（保留最近 60 次，供「最近五次」与闯关地图使用）。 */
export function mergeRun(progress: PqProgress, run: RunRecord): PqProgress {
  const runs = [...progress.runs, run].slice(-MAX_RUNS);
  return { ...progress, runs };
}

/** 记一次听错：同一对同一错法累计次数（孩子一天错 5 次仍是 5 次，不重复建条目）。 */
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

/** 某卷最近五次成绩（旧→新），结算页展示用。 */
export function recentForPaper(progress: PqProgress, paperId: string, limit = 5): number[] {
  return progress.runs
    .filter((r) => r.paperId === paperId)
    .slice(-limit)
    .map((r) => r.score);
}

// ---------------------------------------------------------------------------
// localStorage 读写（任何异常都退化成空进度，不影响闯关）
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
    /* 隐私模式/配额满：闯关仍可继续，只是不落盘 */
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
