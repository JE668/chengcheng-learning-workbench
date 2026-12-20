import { describe, expect, it } from 'vitest';
import {
  groupBySubject,
  rankWeak,
  weakestBySubject,
  weaknessOf,
  type WeakInput,
} from './game-weakness';

function input(patch: Partial<WeakInput> = {}): WeakInput {
  return {
    gameId: 'math-challenge',
    title: '计算挑战',
    subject: '数学',
    best: 100,
    plays: 5,
    level: 3,
    recent: [100, 95, 90],
    ...patch,
  };
}

describe('game-weakness', () => {
  it('没玩过的游戏不算薄弱，只标成没开过', () => {
    const row = weaknessOf(input({ plays: 0, best: 0, recent: [] }));
    expect(row.band).toBe('untried');
    expect(row.score).toBe(0);
    expect(row.reason).toContain('还没开过');
  });

  it('稳定高分 = 很稳，建议试更高一档', () => {
    const row = weaknessOf(input({ best: 120, recent: [118, 120, 119], level: 3 }));
    expect(row.band).toBe('strong');
    expect(row.score).toBeLessThan(25);
    expect(row.reason).toContain('很稳');
  });

  it('打不出最好成绩 + 停在低档 = 很该补，建议回上一档', () => {
    const row = weaknessOf(input({ best: 200, recent: [80, 90, 70], level: 1 }));
    expect(row.band).toBe('veryWeak');
    expect(row.score).toBeGreaterThanOrEqual(65);
    expect(row.reason).toContain('回第 1 档');
  });

  it('最近两次在往下走会加分并说清楚', () => {
    const steady = weaknessOf(input({ best: 100, recent: [90, 90], level: 2 }));
    const falling = weaknessOf(input({ best: 100, recent: [95, 80], level: 2 }));
    // 加 8 分会被 recentAvg 的取整吃掉一两点，这里只要求「确实更高」
    expect(falling.score).toBeGreaterThan(steady.score);
    expect(falling.reason).toContain('往下走');
  });

  it('分数被夹在 0..100 之间', () => {
    expect(weaknessOf(input({ best: 1000, recent: [0, 0], level: 1 })).score).toBeLessThanOrEqual(
      100
    );
    expect(
      weaknessOf(input({ best: 100, recent: [100, 100], level: 3 })).score
    ).toBeGreaterThanOrEqual(0);
  });

  it('最该补的三关：只算玩过的，分数高的在前', () => {
    const rows = [
      weaknessOf(input({ gameId: 'a', plays: 0, best: 0, recent: [] })),
      weaknessOf(input({ gameId: 'b', best: 200, recent: [80, 70], level: 1 })),
      weaknessOf(input({ gameId: 'c', best: 120, recent: [118, 119], level: 3 })),
      weaknessOf(input({ gameId: 'd', best: 100, recent: [60, 60], level: 2 })),
    ];
    const top = rankWeak(rows);
    expect(top.map((r) => r.gameId)).not.toContain('a');
    expect(top[0].gameId).toBe('b');
    expect(top.length).toBe(3);
  });

  it('按学科分组，语数英科在前，其他学科垫后', () => {
    const groups = groupBySubject([
      { subject: '专注', gameId: 'x' },
      { subject: '数学', gameId: 'm1' },
      { subject: '语文', gameId: 'z1' },
      { subject: '数学', gameId: 'm2' },
    ]);
    expect(groups.map((g) => g.subject)).toEqual(['语文', '数学', '专注']);
    expect(groups[1].rows.map((r) => r.gameId)).toEqual(['m1', 'm2']);
  });
});

describe('weakestBySubject 每个学科最该补的一关', () => {
  it('挑薄弱分最高的那一关', () => {
    const rows = [
      weaknessOf(input({ gameId: 'b', subject: '数学', plays: 0, best: 0, recent: [] })),
      weaknessOf(
        input({ gameId: 'c', subject: '数学', best: 200, recent: [80, 90, 70], level: 1 })
      ),
      weaknessOf(
        input({ gameId: 'd', subject: '语文', best: 120, recent: [118, 120, 119], level: 3 })
      ),
    ];
    const map = weakestBySubject(rows);
    expect(map['数学'].gameId).toBe('c');
    expect(map['语文'].gameId).toBe('d');
  });

  it('同分按局数多、再按 gameId 小的在前', () => {
    const rows = [
      weaknessOf(input({ gameId: 'z', subject: '英语', plays: 0, best: 0, recent: [] })),
      weaknessOf(input({ gameId: 'a', subject: '英语', plays: 0, best: 0, recent: [] })),
      weaknessOf(
        input({ gameId: 'm', subject: '英语', plays: 2, best: 100, recent: [60, 60], level: 1 })
      ),
    ];
    expect(weakestBySubject(rows)['英语'].gameId).toBe('m');
    // 整科都没玩过：稳定落到 id 小的那一个
    const fresh = weakestBySubject([rows[0], rows[1]]);
    expect(fresh['英语'].gameId).toBe('a');
  });
});
