import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  makeRng,
  seedFromUrl,
  judgeAnswer,
  RunStats,
  pushRecentResult,
  getRecentResults,
} from '@/lib/ga-engine';

/**
 * GA 引擎库契约：确定性种子、纯规则计分、一局留痕、最近五次成绩。
 * 这些不变量是三个升级游戏（MathChallenge / CompareBalance / CharacterMatch）
 * 共用的地基，改坏了全部游戏一起坏，所以在这里锁住。
 */
describe('makeRng · mulberry32 确定性', () => {
  it('同一种子产生同一序列', () => {
    const a = makeRng(12345);
    const b = makeRng(12345);
    const sa = Array.from({ length: 20 }, () => a.next());
    const sb = Array.from({ length: 20 }, () => b.next());
    expect(sa).toEqual(sb);
  });

  it('不同种子产生不同序列（概率上必然）', () => {
    const a = makeRng(1);
    const b = makeRng(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('int 落在闭区间内；pick 只取原元素；shuffle 不丢元素', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 200; i++) {
      const n = rng.int(1, 6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
    }
    const src = ['a', 'b', 'c'];
    expect(src).toContain(rng.pick(src));
    const shuffled = rng.shuffle(src);
    expect(shuffled).toHaveLength(3);
    expect([...shuffled].sort()).toEqual([...src].sort());
    (expect(src).toEqual(['a', 'b', 'c']), 'shuffle 不得修改原数组');
  });
});

describe('seedFromUrl', () => {
  const origSearch = window.location.search;
  afterEach(() => {
    window.history.replaceState({}, '', origSearch);
  });

  it('读取 ?seed= 数字种子', () => {
    window.history.replaceState({}, '', '/games/math-challenge?seed=42');
    expect(seedFromUrl()).toBe(42);
  });

  it('非数字/缺失 seed 返回 undefined', () => {
    window.history.replaceState({}, '', '/games/math-challenge?seed=abc');
    expect(seedFromUrl()).toBeUndefined();
    window.history.replaceState({}, '', '/games/math-challenge');
    expect(seedFromUrl()).toBeUndefined();
  });
});

describe('judgeAnswer · 计分纯函数', () => {
  it('答对 +10；第二连击起每连击 +5*(streak-1)', () => {
    expect(judgeAnswer({ ok: 'correct', streak: 0 })).toEqual({ streak: 1, scoreDelta: 10 });
    expect(judgeAnswer({ ok: 'correct', streak: 1 })).toEqual({ streak: 2, scoreDelta: 15 });
    expect(judgeAnswer({ ok: 'correct', streak: 2 })).toEqual({ streak: 3, scoreDelta: 20 });
  });

  it('答错清空连击、不扣分', () => {
    expect(judgeAnswer({ ok: 'wrong', streak: 5 })).toEqual({ streak: 0, scoreDelta: 0 });
  });

  it('base/bonus 可配置', () => {
    expect(judgeAnswer({ ok: 'correct', streak: 0, base: 5, bonusPerStreak: 2 })).toEqual({
      streak: 1,
      scoreDelta: 5,
    });
  });
});

describe('RunStats · 一局留痕', () => {
  it('空局 summary 为空串', () => {
    expect(new RunStats().summary()).toBe('');
  });

  it('统计对错、最长连击与全对鼓励', () => {
    const s = new RunStats();
    s.mark(1, true, 1);
    s.mark(2, true, 2);
    s.mark(3, false, 0);
    expect(s.total).toBe(3);
    expect(s.correct).toBe(2);
    expect(s.bestStreak).toBe(2);
    const sum = s.summary();
    expect(sum).toContain('答对 2/3');
    expect(sum).toContain('最长连击 x2');
    expect(sum).not.toContain('全对');
  });

  it('全对时给 🌟 全对！前缀', () => {
    const s = new RunStats();
    s.mark(1, true, 1);
    s.mark(2, true, 2);
    expect(s.summary().startsWith('🌟 全对！')).toBe(true);
  });

  it('reset 清空留痕', () => {
    const s = new RunStats();
    s.mark(1, true, 1);
    s.reset();
    expect(s.total).toBe(0);
  });
});

describe('最近五次成绩 · localStorage', () => {
  const KEY = 'cc:gaRecent:v1:test-game';
  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => localStorage.removeItem(KEY));

  it('空时无记录', () => {
    expect(getRecentResults('test-game')).toEqual([]);
  });

  it('push 后按旧→新返回，且最多保留 5 条', () => {
    for (let i = 1; i <= 7; i++) pushRecentResult('test-game', i * 10);
    expect(getRecentResults('test-game')).toEqual([30, 40, 50, 60, 70]);
  });

  it('损坏数据不炸，读回空数组', () => {
    localStorage.setItem(KEY, '{oops');
    expect(getRecentResults('test-game')).toEqual([]);
    pushRecentResult('test-game', 5);
    expect(getRecentResults('test-game')).toEqual([5]);
  });
});
