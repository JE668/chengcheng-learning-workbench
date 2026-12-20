import { describe, it, expect, beforeEach } from 'vitest';
import { RUN_LOG_KEY, readRunLog, recordRunLog, weeklyReport } from './game-weekly';

const NOW = new Date(2026, 11, 20, 12, 0, 0).getTime();
const DAY = 24 * 3600 * 1000;
const subjectOf = (id: string) => (id === 'game-a' ? '数学' : id === 'game-b' ? '语文' : undefined);

beforeEach(() => localStorage.clear());

describe('闯关流水 recordRunLog', () => {
  it('一题没答不落账，答了才记', () => {
    expect(recordRunLog('game-a', 0, 0, 10, NOW)).toBeNull();
    expect(readRunLog()).toEqual([]);
    const e = recordRunLog('game-a', 6, 8, 120, NOW);
    expect(e).toMatchObject({ gameId: 'game-a', correct: 6, total: 8, score: 120, at: NOW });
    expect(readRunLog()).toHaveLength(1);
  });

  it('correct 超界会被钳到 0..total，坏数据读出来被丢掉', () => {
    recordRunLog('game-a', 99, 8, 10, NOW);
    recordRunLog('game-a', -3, 8, 10, NOW);
    const rows = readRunLog();
    expect(rows.map((r) => r.correct)).toEqual([8, 0]);
    localStorage.setItem(RUN_LOG_KEY, '{"oops":1}');
    expect(readRunLog()).toEqual([]);
  });

  it('只留最近 400 条', () => {
    for (let i = 0; i < 405; i += 1) recordRunLog('game-a', 1, 2, 1, NOW - i);
    expect(readRunLog()).toHaveLength(400);
  });
});

describe('本周正确率周报 weeklyReport', () => {
  it('没记录时是空周报', () => {
    const r = weeklyReport(NOW, subjectOf);
    expect(r).toMatchObject({
      runs: 0,
      days: 0,
      total: 0,
      correct: 0,
      accuracy: null,
      prevAccuracy: null,
      delta: null,
      subjects: [],
      bestGame: null,
      weakestGame: null,
    });
  });

  it('最近 7 天汇总正确率，并和前 7 天比涨跌', () => {
    // 这周：game-a 6/8 + 7/8，game-b 3/5 → 16/21 = 76%
    recordRunLog('game-a', 6, 8, 80, NOW - 1 * DAY);
    recordRunLog('game-b', 3, 5, 70, NOW - 2 * DAY);
    recordRunLog('game-a', 7, 8, 90, NOW - 3 * DAY);
    // 前 7 天：game-a 4/10，game-b 3/5 → 7/15 = 47%
    recordRunLog('game-a', 4, 10, 40, NOW - 8 * DAY);
    recordRunLog('game-b', 3, 5, 60, NOW - 10 * DAY);
    // 太老的、未来的都不算
    recordRunLog('game-a', 0, 10, 0, NOW - 15 * DAY);
    recordRunLog('game-c', 0, 10, 0, NOW + 1 * DAY);

    const r = weeklyReport(NOW, subjectOf);
    expect(r.runs).toBe(3);
    expect(r.days).toBe(3);
    expect(r.total).toBe(21);
    expect(r.correct).toBe(16);
    expect(r.accuracy).toBe(76);
    expect(r.prevAccuracy).toBe(47);
    expect(r.delta).toBe(29);
    expect(r.subjects.map((s) => s.name)).toEqual(['语文', '数学']);
    const chinese = r.subjects[0];
    expect(chinese).toMatchObject({ name: '语文', runs: 1, total: 5, accuracy: 60 });
    const math = r.subjects[1];
    expect(math).toMatchObject({ name: '数学', runs: 2, total: 16, accuracy: 81 });
    expect(r.bestGame).toEqual({ gameId: 'game-a', accuracy: 81, delta: 41 });
    expect(r.weakestGame).toEqual({ gameId: 'game-b', accuracy: 60 });
  });

  it('第一次有记录：没有前 7 天可比的，delta 为 null', () => {
    recordRunLog('game-a', 5, 10, 50, NOW - 1 * DAY);
    const r = weeklyReport(NOW, subjectOf);
    expect(r.accuracy).toBe(50);
    expect(r.prevAccuracy).toBeNull();
    expect(r.delta).toBeNull();
    expect(r.bestGame).toBeNull();
    expect(r.weakestGame).toEqual({ gameId: 'game-a', accuracy: 50 });
  });

  it('没涨的游戏不算进步最大；答不够 3 题的不评为最该回头看', () => {
    recordRunLog('game-a', 5, 5, 50, NOW - 9 * DAY);
    recordRunLog('game-a', 5, 5, 50, NOW - 1 * DAY); // 没涨
    recordRunLog('game-a', 0, 2, 0, NOW - 1 * DAY); // 0/2 只有 2 题
    const r = weeklyReport(NOW, subjectOf);
    expect(r.bestGame).toBeNull();
    expect(r.weakestGame?.gameId).toBe('game-a');
    expect(r.weakestGame?.accuracy).toBe(71); // 5/7
  });

  it('没传 subjectOf 就不排学科条', () => {
    recordRunLog('game-a', 6, 8, 80, NOW - 1 * DAY);
    expect(weeklyReport(NOW).subjects).toEqual([]);
    expect(weeklyReport(NOW).runs).toBe(1);
  });
});

describe('周报 · 故事答题也进流水', () => {
  it('故事答题算进总题数与正确率，但没有学科、不进学科条', () => {
    recordRunLog('story-capture', 1, 3, 10, NOW - 1000);
    recordRunLog('game-a', 4, 5, 40, NOW - 2000);
    const r = weeklyReport(NOW, subjectOf);
    expect(r.runs).toBe(2);
    expect(r.total).toBe(8);
    expect(r.correct).toBe(5);
    expect(r.subjects.map((s) => s.name)).toEqual(['数学']);
  });
});
