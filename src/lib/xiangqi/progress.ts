/**
 * 🀄 象棋学堂进度（localStorage，单设备一份）。
 *
 * 只记「哪几课看完了、哪几道杀法题解出来了」——象棋课没有分数，进度就是这两张表。
 * 读写任何异常都退化成空进度：隐私模式下课照上，只是不落盘。
 */
export const STORAGE_KEY = 'cc:xiangqi:v1';

export interface XiangqiProgress {
  /** 已看完的课（Lesson.id） */
  lessons: string[];
  /** 已解出的杀法题（Puzzle.id） */
  puzzles: string[];
  /** 自己走通、没点过「看答案」的课/题 id —— 和「看完了」分开记 */
  hands: string[];
}

export function emptyProgress(): XiangqiProgress {
  return { lessons: [], puzzles: [], hands: [] };
}

/** 往一张表里加一条（已存在就不动，保持原顺序，孩子看到的是「按看的顺序排」）。 */
export function addDone(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

export function loadProgress(): XiangqiProgress {
  if (typeof window === 'undefined') return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<XiangqiProgress>;
    const pick = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
      lessons: pick(parsed.lessons),
      puzzles: pick(parsed.puzzles),
      hands: pick(parsed.hands),
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: XiangqiProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* 隐私模式/配额满：课照上，只是不落盘 */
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
const EMPTY: XiangqiProgress = emptyProgress();
let snapshot: XiangqiProgress = EMPTY;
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

export function getProgressSnapshot(): XiangqiProgress {
  return snapshot;
}

export function getProgressServerSnapshot(): XiangqiProgress {
  return EMPTY;
}

function commit(next: XiangqiProgress) {
  snapshot = next;
  saveProgress(next);
  for (const listener of listeners) listener();
}

export function markLessonDone(id: string, hand = false): void {
  commit({
    ...snapshot,
    lessons: addDone(snapshot.lessons, id),
    hands: hand ? addDone(snapshot.hands, id) : snapshot.hands,
  });
}

export function markPuzzleSolved(id: string, hand = false): void {
  commit({
    ...snapshot,
    puzzles: addDone(snapshot.puzzles, id),
    hands: hand ? addDone(snapshot.hands, id) : snapshot.hands,
  });
}

export function resetProgress(): void {
  clearProgress();
  snapshot = emptyProgress();
  for (const listener of listeners) listener();
}

/** 亲手走通的课/题数量（不含看答案的）。 */
export function handCount(progress: XiangqiProgress): number {
  return progress.hands.length;
}

export function doneCount(progress: XiangqiProgress): number {
  return progress.lessons.length + progress.puzzles.length;
}
