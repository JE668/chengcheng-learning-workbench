import { describe, expect, it, beforeEach } from 'vitest';
import {
  FOCUS_STAT_KEY,
  focusGoal,
  focusLine,
  focusRunCount,
  lastFocusRun,
  recentFocusRuns,
  recordFocusRun,
} from './game-focus-log';

beforeEach(() => {
  localStorage.clear();
});

const G = 'tone-detective';
const TAG = '第 3 声';

describe('练习局成绩留痕', () => {
  it('记一次就能读回来，读的是最近那次', () => {
    recordFocusRun(G, TAG, 3, 8, 1000);
    recordFocusRun(G, TAG, 5, 8, 2000);
    const last = lastFocusRun(G, TAG);
    expect(last?.correct).toBe(5);
    expect(last?.total).toBe(8);
    expect(focusRunCount(G, TAG)).toBe(2);
  });

  it('没练过返回 null；别的题型不算', () => {
    expect(lastFocusRun(G, TAG)).toBeNull();
    recordFocusRun(G, '第 2 声', 1, 8, 1000);
    expect(lastFocusRun(G, TAG)).toBeNull();
    expect(lastFocusRun(G, '第 2 声')?.correct).toBe(1);
  });

  it('一题没答（total 0）不落账，坏数据读成空', () => {
    expect(recordFocusRun(G, TAG, 0, 0)).toBeNull();
    expect(focusRunCount(G, TAG)).toBe(0);
    localStorage.setItem(FOCUS_STAT_KEY, '{不是数组}');
    expect(lastFocusRun(G, TAG)).toBeNull();
    localStorage.setItem(FOCUS_STAT_KEY, JSON.stringify([{ gameId: 1 }]));
    expect(lastFocusRun(G, TAG)).toBeNull();
  });

  it('目标题数：多两题和 75% 取大的，封顶总题数', () => {
    const prev = { gameId: G, tag: TAG, correct: 3, total: 8, at: 1 };
    expect(focusGoal(prev, 8)).toBe(6);
    expect(focusGoal({ ...prev, correct: 6 }, 8)).toBe(8);
    expect(focusGoal({ ...prev, correct: 0 }, 4)).toBe(3);
    expect(focusGoal(null, 8)).toBe(0);
  });

  it('已经满分就保持满分，不往下压', () => {
    expect(focusGoal({ gameId: G, tag: TAG, correct: 8, total: 8, at: 1 }, 8)).toBe(8);
  });

  it('四种说法：第一次 / 比上次多 / 和上次一样 / 退步', () => {
    const prev = { gameId: G, tag: TAG, correct: 3, total: 8, at: 1 };
    expect(focusLine(TAG, null, 4, 8)).toContain('第一次练这一类');
    expect(focusLine(TAG, prev, 6, 8)).toContain('比上次 3/8 多 3 题');
    expect(focusLine(TAG, prev, 3, 8)).toContain('目标 6/8');
    expect(focusLine(TAG, prev, 1, 8)).toContain('先稳住 6/8');
    expect(focusLine(TAG, prev, 8, 8)).toContain('全对了');
    expect(focusLine(TAG, prev, 0, 0)).toContain('没答完');
  });
});

describe('练习局折线的数据', () => {
  it('按时间旧 → 新取最近 5 次，别的题型不混进来', () => {
    for (let i = 1; i <= 7; i += 1) recordFocusRun(G, TAG, i, 8, i * 1000);
    recordFocusRun(G, '第 2 声', 1, 8, 8000);
    const runs = recentFocusRuns(G, TAG);
    expect(runs.map((r) => r.correct)).toEqual([3, 4, 5, 6, 7]);
    expect(recentFocusRuns(G, TAG, 2).map((r) => r.correct)).toEqual([6, 7]);
    expect(recentFocusRuns(G, TAG, 0)).toEqual([]);
    expect(recentFocusRuns('别的游戏', TAG)).toEqual([]);
  });
});
