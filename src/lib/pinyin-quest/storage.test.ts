// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  bumpMistake,
  emptyProgress,
  mergeRun,
  paperDoneOn,
  practiceStreak,
  recentForPaper,
  weakPairs,
  weekPracticeDays,
  type RunRecord,
} from './storage';

function run(date: string, score: number, paperId = 'p1'): RunRecord {
  return { date, paperId, mode: 'paper', score, stars: 3, correct: 4, total: 4 };
}

describe('练习进度（localStorage 快照的纯函数部分）', () => {
  it('mergeRun 追加并只保留最近 60 次', () => {
    let progress = emptyProgress();
    for (let i = 0; i < 65; i++) progress = mergeRun(progress, run('2026-12-14', i));
    expect(progress.runs).toHaveLength(60);
    expect(progress.runs[59].score).toBe(64);
    expect(progress.runs[0].score).toBe(5);
  });

  it('bumpMistake 同一对同一错法累计次数，不同错法分开记', () => {
    let progress = emptyProgress();
    progress = bumpMistake(progress, { pair: 'b-d', shown: 'd', answer: 'b', date: '2026-12-14' });
    progress = bumpMistake(progress, { pair: 'b-d', shown: 'd', answer: 'b', date: '2026-12-14' });
    progress = bumpMistake(progress, { pair: 'b-d', shown: 'p', answer: 'b', date: '2026-12-15' });
    expect(weakPairs(progress)).toHaveLength(2);
    expect(weakPairs(progress)[0].count).toBe(2);
    expect(weakPairs(progress)[0].shown).toBe('d');
  });

  it('weakPairs 按错误次数倒序并截断', () => {
    let progress = emptyProgress();
    for (const [pair, n] of [
      ['b-d', 3],
      ['an-ang', 1],
      ['z-zh', 5],
      ['u-ü', 2],
      ['n-l', 4],
    ] as const) {
      for (let i = 0; i < n; i++) {
        progress = bumpMistake(progress, {
          pair,
          shown: pair.split('-')[1],
          answer: pair.split('-')[0],
          date: '2026-12-14',
        });
      }
    }
    expect(weakPairs(progress, 3).map((m) => m.pair)).toEqual(['z-zh', 'n-l', 'b-d']);
  });

  it('paperDoneOn 只认当天', () => {
    const progress = mergeRun(emptyProgress(), run('2026-12-14', 80));
    expect(paperDoneOn(progress, 'p1', '2026-12-14')).toBe(true);
    expect(paperDoneOn(progress, 'p1', '2026-12-15')).toBe(false);
    expect(paperDoneOn(progress, 'p2', '2026-12-14')).toBe(false);
  });

  it('weekPracticeDays 从本周一起算', () => {
    let progress = emptyProgress();
    progress = mergeRun(progress, run('2026-12-13', 70)); // 周日（上一周）
    progress = mergeRun(progress, run('2026-12-14', 80)); // 周一
    progress = mergeRun(progress, run('2026-12-16', 90)); // 周三
    expect(weekPracticeDays(progress, new Date('2026-12-16T09:00:00'))).toEqual([
      '2026-12-14',
      '2026-12-16',
    ]);
  });

  it('practiceStreak 今天没练则从昨天往前数', () => {
    let progress = emptyProgress();
    for (const day of ['2026-12-14', '2026-12-15', '2026-12-16']) {
      progress = mergeRun(progress, run(day, 80));
    }
    expect(practiceStreak(progress, new Date('2026-12-16T20:00:00'))).toBe(3);
    expect(practiceStreak(progress, new Date('2026-12-17T08:00:00'))).toBe(3);
    expect(practiceStreak(progress, new Date('2026-12-19T08:00:00'))).toBe(0);
  });

  it('recentForPaper 只取该卷最近五次，旧→新', () => {
    let progress = emptyProgress();
    for (let i = 0; i < 7; i++) progress = mergeRun(progress, run('2026-12-14', 60 + i));
    progress = mergeRun(progress, run('2026-12-14', 99, 'p2'));
    expect(recentForPaper(progress, 'p1')).toEqual([62, 63, 64, 65, 66]);
    expect(recentForPaper(progress, 'p2')).toEqual([99]);
  });
});
