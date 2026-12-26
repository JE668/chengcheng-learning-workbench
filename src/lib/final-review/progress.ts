/**
 * 🗂️ 期末冲刺进度存储（localStorage，单设备一份）
 *
 * 仿 pinyin-quest/storage.ts 的 useSyncExternalStore 模式：首帧空进度，
 * 不会出现「服务端没记录、客户端有记录」的 hydration mismatch，也不用在 effect 里 setState。
 */
import {
  FINAL_REVIEW_STORAGE_KEY,
  runKey,
  type FinalReviewBest,
  type FinalReviewProgress,
  type FinalReviewRunRecord,
} from './rules';
import type { FinalReviewDifficulty } from './types';

const MAX_RUNS = 60;

export function emptyProgress(): FinalReviewProgress {
  return { runs: [], best: {} };
}

/** 追加一次成绩，更新该关该难度最佳星数（星数相同取正确率高 / 更新的一次）。 */
export function mergeRun(
  progress: FinalReviewProgress,
  run: FinalReviewRunRecord
): FinalReviewProgress {
  const runs = [...progress.runs, run].slice(-MAX_RUNS);
  const key = runKey(run.levelId, run.difficulty ?? 'basic');
  const prev = progress.best[key];
  const better =
    !prev || run.stars > prev.stars || (run.stars === prev.stars && run.correct >= prev.correct);
  const best = better
    ? {
        ...progress.best,
        [key]: { stars: run.stars, correct: run.correct, total: run.total, date: run.date },
      }
    : progress.best;
  return { runs, best };
}

/** 某关某难度最近五次成绩（旧→新），结算页展示。 */
export function recentForLevel(
  progress: FinalReviewProgress,
  levelId: string,
  difficulty: FinalReviewDifficulty = 'basic',
  limit = 5
): FinalReviewRunRecord[] {
  return progress.runs
    .filter((r) => r.levelId === levelId && (r.difficulty ?? 'basic') === difficulty)
    .slice(-limit);
}

/** 该关某难度最佳星数；没考过返回 0。 */
export function bestStars(
  progress: FinalReviewProgress,
  levelId: string,
  difficulty: FinalReviewDifficulty = 'basic'
): 0 | 1 | 2 | 3 {
  return progress.best[runKey(levelId, difficulty)]?.stars ?? 0;
}

/** 某学科某难度已经拿到星的关卡数（≥1 星算过关）。 */
export function clearedCount(
  progress: FinalReviewProgress,
  levelIds: string[],
  difficulty: FinalReviewDifficulty = 'basic'
): number {
  return levelIds.filter((id) => bestStars(progress, id, difficulty) >= 1).length;
}

// ---------------------------------------------------------------------------
// localStorage 读写（任何异常都退化成空进度，不影响闯关）
// ---------------------------------------------------------------------------

function isRun(v: unknown): v is FinalReviewRunRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as FinalReviewRunRecord;
  return (
    typeof r.date === 'string' &&
    typeof r.levelId === 'string' &&
    typeof r.correct === 'number' &&
    typeof r.total === 'number'
  );
}

export function loadProgress(): FinalReviewProgress {
  if (typeof window === 'undefined') return emptyProgress();
  try {
    const raw = window.localStorage.getItem(FINAL_REVIEW_STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<FinalReviewProgress>;
    const runs = Array.isArray(parsed.runs) ? parsed.runs.filter(isRun) : [];
    const best: Record<string, FinalReviewBest> = {};
    if (parsed.best && typeof parsed.best === 'object') {
      for (const [k, v] of Object.entries(parsed.best)) {
        if (v && typeof v === 'object' && typeof (v as FinalReviewBest).stars === 'number') {
          best[k] = v as FinalReviewBest;
        }
      }
    }
    return { runs: runs.slice(-MAX_RUNS), best };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: FinalReviewProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FINAL_REVIEW_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* 隐私模式/配额满：闯关仍可继续，只是不落盘 */
  }
}

export function clearProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FINAL_REVIEW_STORAGE_KEY);
  } catch {
    /* 忽略 */
  }
}

// ---------------------------------------------------------------------------
// 进度仓库（useSyncExternalStore 数据源）
// ---------------------------------------------------------------------------

/** 服务端与首帧共用的空快照：必须稳定引用，否则 useSyncExternalStore 会死循环。 */
const EMPTY: FinalReviewProgress = { runs: [], best: {} };
let snapshot: FinalReviewProgress = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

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

export function getProgressSnapshot(): FinalReviewProgress {
  return snapshot;
}

export function getProgressServerSnapshot(): FinalReviewProgress {
  return EMPTY;
}

function commit(next: FinalReviewProgress) {
  snapshot = next;
  saveProgress(next);
  for (const listener of listeners) listener();
}

export function recordRun(run: FinalReviewRunRecord): void {
  commit(mergeRun(snapshot, run));
}

export function resetProgress(): void {
  clearProgress();
  commit(emptyProgress());
}

/** 测试用：清空内存快照并回到未水合状态。 */
export function _resetForTests(): void {
  snapshot = EMPTY;
  hydrated = false;
}
