// 📝 故事小问题答错了几次：按章节记在本机，刷新页面也还记得。
// 捕捉成功时读出来写进「这一集的题你试了 N 次」的复盘，读完就清掉这一章。
// 键 cc:storyQuizTry:v1 存一张表 { chapterId: 次数 }，最多留 200 章。

export const STORY_TRY_KEY = 'cc:storyQuizTry:v1';
export const STORY_TRY_LIMIT = 200;

function readAll(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORY_TRY_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
    }
    return out;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, number>): void {
  try {
    window.localStorage.setItem(STORY_TRY_KEY, JSON.stringify(all));
  } catch {
    // 存不进去也不影响这一次答题
  }
}

/** 这一集的小问题答错过几次（没答错过就是 0） */
export function readStoryWrong(chapterId: string): number {
  if (!chapterId) return 0;
  return readAll()[chapterId] ?? 0;
}

/** 答错一次：+1 并落盘，返回这一集累计答错次数 */
export function bumpStoryWrong(chapterId: string): number {
  if (!chapterId) return 0;
  const all = readAll();
  const next = (all[chapterId] ?? 0) + 1;
  // 删掉再插到末尾，超出上限时丢最旧的那一章
  delete all[chapterId];
  all[chapterId] = next;
  const keys = Object.keys(all);
  while (keys.length > STORY_TRY_LIMIT) {
    const old = keys.shift();
    if (old !== undefined) delete all[old];
  }
  writeAll(all);
  return next;
}

/** 捕捉成功（或这一章已经答对）后清掉这一章的错题次数 */
export function clearStoryWrong(chapterId: string): void {
  if (!chapterId) return;
  const all = readAll();
  if (!(chapterId in all)) return;
  delete all[chapterId];
  writeAll(all);
}
