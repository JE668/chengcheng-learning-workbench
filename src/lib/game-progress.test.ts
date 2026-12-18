import { describe, expect, it } from 'vitest';
import {
  RECENT_LIMIT,
  bondTotalsToXp,
  mergeRecentScores,
  mokoKeyForGame,
  normalizeBondXp,
  normalizeRecentScores,
} from './game-progress';

describe('game-progress', () => {
  it('游戏 id → 镇守萌可 key；未知 id 返回 null', () => {
    expect(mokoKeyForGame('math-challenge')).toBe('courageping');
    expect(mokoKeyForGame('word-bake')).toBe('singping');
    expect(mokoKeyForGame('not-a-game')).toBeNull();
  });

  it('normalizeRecentScores：只认已知游戏、丢掉非数字、截到最近 5 条', () => {
    const out = normalizeRecentScores({
      'math-challenge': [1, 2, 3, 4, 5, 6, 7],
      'unknown-game': [9, 9],
      'word-bake': 'not-an-array',
      'make-ten': [3, null, 'x', 8],
    });
    expect(out['math-challenge']).toEqual([3, 4, 5, 6, 7]);
    expect(out['unknown-game']).toBeUndefined();
    expect(out['word-bake']).toBeUndefined();
    expect(out['make-ten']).toEqual([3, 8]);
  });

  it('normalizeRecentScores：坏输入一律空表', () => {
    expect(normalizeRecentScores(null)).toEqual({});
    expect(normalizeRecentScores('nope')).toEqual({});
    expect(normalizeRecentScores({ 'math-challenge': [] })).toEqual({});
  });

  it('normalizeBondXp：只认 mokoChars 里的 key，负数归零', () => {
    const out = normalizeBondXp({
      courageping: { xp: 130, plays: 3 },
      singping: { xp: -50, plays: 'x' },
      nobody: { xp: 999, plays: 9 },
    });
    expect(out.courageping).toEqual({ xp: 130, plays: 3 });
    expect(out.singping).toEqual({ xp: 0, plays: 0 });
    expect(out.nobody).toBeUndefined();
  });

  it('bondTotalsToXp：同一只萌可镇守多个游戏时跨游戏累计', () => {
    const out = bondTotalsToXp([
      { gameId: 'math-challenge', xp: 100, plays: 3 },
      { gameId: 'castle-defense', xp: 60, plays: 2 },
      { gameId: 'word-bake', xp: 40, plays: 1 },
      { gameId: 'unknown-game', xp: 999, plays: 9 },
    ]);
    expect(out.courageping).toEqual({ xp: 160, plays: 5 });
    expect(out.singping).toEqual({ xp: 40, plays: 1 });
    expect(Object.keys(out).sort()).toEqual(['courageping', 'singping']);
  });

  it('mergeRecentScores：服务端看得更远就用服务端，本机更长就用本机', () => {
    expect(mergeRecentScores([], [10, 20, 30])).toEqual([10, 20, 30]);
    expect(mergeRecentScores([10, 20, 30], [])).toEqual([10, 20, 30]);
    expect(mergeRecentScores([5], [1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
    // 等长时以台账为准：两边都是「最近 5 次」，台账是跨设备的那一份。
    expect(mergeRecentScores([7, 8], [1, 2])).toEqual([1, 2]);
    expect(mergeRecentScores([], [])).toEqual([]);
  });

  it('mergeRecentScores：两侧都截到最近 5 条', () => {
    const long = [1, 2, 3, 4, 5, 6, 7];
    expect(mergeRecentScores(long, long).length).toBe(RECENT_LIMIT);
    expect(mergeRecentScores(long, [])).toEqual([3, 4, 5, 6, 7]);
  });
});
