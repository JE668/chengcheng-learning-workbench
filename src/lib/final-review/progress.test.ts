import { beforeEach, describe, expect, it } from 'vitest';
import {
  _resetForTests,
  bestStars,
  clearedCount,
  emptyProgress,
  getProgressServerSnapshot,
  getProgressSnapshot,
  mergeRun,
  recentForLevel,
  recordRun,
  resetProgress,
  subscribeProgress,
} from './progress';

const run = (
  levelId: string,
  correct: number,
  stars: 0 | 1 | 2 | 3,
  total = 8,
  date = '2026-12-26'
) => ({
  date,
  levelId,
  correct,
  total,
  stars,
});

describe('期末冲刺进度存储', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgress();
    _resetForTests();
  });

  it('空进度：没有成绩、星数为 0', () => {
    expect(emptyProgress()).toEqual({ runs: [], best: {} });
    expect(bestStars(emptyProgress(), 'math-01')).toBe(0);
    expect(recentForLevel(emptyProgress(), 'math-01')).toEqual([]);
    expect(clearedCount(emptyProgress(), ['math-01', 'math-02'])).toBe(0);
  });

  it('mergeRun：保留该关最佳星数，星数相同取正确率更高的一次', () => {
    let p = mergeRun(emptyProgress(), run('math-01', 6, 1));
    expect(bestStars(p, 'math-01')).toBe(1);
    p = mergeRun(p, run('math-01', 8, 3));
    expect(bestStars(p, 'math-01')).toBe(3);
    p = mergeRun(p, run('math-01', 7, 2));
    expect(bestStars(p, 'math-01')).toBe(3);
    p = mergeRun(p, run('math-01', 9, 3));
    expect(p.best['math-01'].correct).toBe(9);
  });

  it('recentForLevel：只取该关最近五次（旧→新）', () => {
    let p = emptyProgress();
    for (let i = 1; i <= 7; i++) p = mergeRun(p, run('math-01', i, 1));
    p = mergeRun(p, run('math-02', 8, 3));
    const recent = recentForLevel(p, 'math-01');
    expect(recent).toHaveLength(5);
    expect(recent.map((r) => r.correct)).toEqual([3, 4, 5, 6, 7]);
  });

  it('clearedCount：≥1 星算过关', () => {
    let p = emptyProgress();
    p = mergeRun(p, run('math-01', 6, 1));
    p = mergeRun(p, run('math-02', 5, 0));
    p = mergeRun(p, run('math-03', 8, 3));
    expect(clearedCount(p, ['math-01', 'math-02', 'math-03', 'math-04'])).toBe(2);
  });

  it('recordRun 写 localStorage，重新 load 后可读回；首帧（服务端快照）恒为空', () => {
    expect(getProgressServerSnapshot()).toEqual({ runs: [], best: {} });
    const seen: number[] = [];
    const unsub = subscribeProgress(() => seen.push(1));
    recordRun(run('chinese-01', 8, 3));
    expect(getProgressSnapshot().runs).toHaveLength(1);
    const raw = window.localStorage.getItem('cc:finalReview:v1');
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).best['chinese-01'].stars).toBe(3);
    unsub();
    expect(seen.length).toBeGreaterThanOrEqual(1);
  });

  it('损坏的存储不影响使用：退回空进度', () => {
    window.localStorage.setItem('cc:finalReview:v1', '{not json');
    _resetForTests();
    const unsub = subscribeProgress(() => {});
    expect(getProgressSnapshot()).toEqual({ runs: [], best: {} });
    unsub();
  });

  it('难度分开记：基础记在关卡 id，提升记在 :advanced 键，互不覆盖', () => {
    let p = emptyProgress();
    p = mergeRun(p, run('math-01', 10, 2, 12));
    p = mergeRun(p, { ...run('math-01', 6, 3, 6), difficulty: 'advanced' });
    expect(bestStars(p, 'math-01')).toBe(2);
    expect(bestStars(p, 'math-01', 'basic')).toBe(2);
    expect(bestStars(p, 'math-01', 'advanced')).toBe(3);
    expect(p.best['math-01'].stars).toBe(2);
    expect(p.best['math-01:advanced'].stars).toBe(3);
    expect(bestStars(p, 'math-02', 'advanced')).toBe(0);
  });

  it('recentForLevel：按难度分别取最近五次', () => {
    let p = emptyProgress();
    for (let i = 1; i <= 7; i++) {
      p = mergeRun(p, { ...run('math-01', i, 1), difficulty: 'basic' });
      p = mergeRun(p, { ...run('math-01', i, 2, 6), difficulty: 'advanced' });
    }
    expect(recentForLevel(p, 'math-01').map((r) => r.correct)).toEqual([3, 4, 5, 6, 7]);
    expect(recentForLevel(p, 'math-01', 'advanced').map((r) => r.stars)).toEqual([2, 2, 2, 2, 2]);
    expect(recentForLevel(p, 'math-01', 'advanced')).toHaveLength(5);
  });

  it('clearedCount：分难度统计', () => {
    let p = emptyProgress();
    p = mergeRun(p, run('math-01', 6, 1));
    p = mergeRun(p, { ...run('math-02', 5, 3, 6), difficulty: 'advanced' });
    expect(clearedCount(p, ['math-01', 'math-02'])).toBe(1);
    expect(clearedCount(p, ['math-01', 'math-02'], 'advanced')).toBe(1);
    expect(clearedCount(p, ['math-01', 'math-02'], 'basic')).toBe(1);
  });

  it('旧记录没有 difficulty 字段：自动算作基础成绩', () => {
    const legacy = {
      date: '2026-12-26',
      levelId: 'chinese-01',
      correct: 10,
      total: 12,
      stars: 2 as const,
    };
    const p = mergeRun(emptyProgress(), legacy);
    expect(bestStars(p, 'chinese-01')).toBe(2);
    expect(bestStars(p, 'chinese-01', 'basic')).toBe(2);
    expect(bestStars(p, 'chinese-01', 'advanced')).toBe(0);
    expect(recentForLevel(p, 'chinese-01', 'basic')).toHaveLength(1);
    expect(recentForLevel(p, 'chinese-01', 'advanced')).toEqual([]);
  });
});
