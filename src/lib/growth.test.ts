import { describe, expect, it } from 'vitest';
import {
  RECENT_LIMIT,
  buildGrowthRows,
  filterGrowthRows,
  normalizeRecent,
  summarizeGrowth,
  trendLabel,
  trendOf,
} from './growth';
import type { GrowthGameMeta } from './growth';
import type { GameStat } from './adventure-map';

const META: GrowthGameMeta[] = [
  { id: 'math-challenge', title: '口算大闯关', mokoKey: 'courageping', subject: '数学' },
  { id: 'make-ten', title: '凑十小魔法', mokoKey: 'gemsping', subject: '数学' },
  { id: 'word-match', title: '听音取词', mokoKey: 'hopeping', subject: '英语' },
  { id: 'tone-slide', title: '声调滑梯', mokoKey: 'singping', subject: '语文' },
];

describe('trendOf', () => {
  it('没有成绩时是 none', () => {
    expect(trendOf([])).toEqual({ trend: 'none', delta: null });
  });

  it('只有一次成绩还比不出趋势', () => {
    expect(trendOf([88])).toEqual({ trend: 'none', delta: null });
  });

  it('只看最后两次，涨跌持平各有自己的标签', () => {
    expect(trendOf([10, 20, 35])).toEqual({ trend: 'up', delta: 15 });
    expect(trendOf([90, 60])).toEqual({ trend: 'down', delta: -30 });
    expect(trendOf([50, 50])).toEqual({ trend: 'flat', delta: 0 });
  });
});

describe('normalizeRecent', () => {
  it('超过五次只留最新的五个', () => {
    const out = normalizeRecent([1, 2, 3, 4, 5, 6, 7]);
    expect(out).toEqual([3, 4, 5, 6, 7]);
    expect(out).toHaveLength(RECENT_LIMIT);
  });

  it('非数字、负数、小数都被清掉或取整', () => {
    expect(normalizeRecent([12, 'x', -3, 45.7, null, Number.NaN])).toEqual([12, 45]);
  });

  it('不是数组就当作没有成绩', () => {
    expect(normalizeRecent(undefined)).toEqual([]);
    expect(normalizeRecent('88')).toEqual([]);
  });
});

describe('buildGrowthRows', () => {
  const stats: Record<string, GameStat> = {
    'math-challenge': { best: 92, plays: 6, level: 3 },
    'word-match': { best: 70, plays: 2, level: 1 },
  };
  const recent = {
    'math-challenge': [40, 60, 92],
    'word-match': [70, 70],
  };

  it('玩过的排前面，再按局数、最高分', () => {
    const rows = buildGrowthRows(META, stats, recent);
    expect(rows.map((r) => r.id)).toEqual([
      'math-challenge',
      'word-match',
      'make-ten',
      'tone-slide',
    ]);
  });

  it('没玩过的游戏补零，但标题照旧', () => {
    const rows = buildGrowthRows(META, stats, recent);
    const empty = rows.find((r) => r.id === 'make-ten');
    expect(empty).toMatchObject({
      best: 0,
      plays: 0,
      level: 1,
      recent: [],
      trend: 'none',
      delta: null,
    });
    expect(empty?.title).toBe('凑十小魔法');
  });

  it('趋势跟着最近五次一起算出来', () => {
    const rows = buildGrowthRows(META, stats, recent);
    expect(rows.find((r) => r.id === 'math-challenge')).toMatchObject({ trend: 'up', delta: 32 });
    expect(rows.find((r) => r.id === 'word-match')).toMatchObject({ trend: 'flat', delta: 0 });
  });

  it('脏数据不会把档位打成 0', () => {
    const rows = buildGrowthRows(
      META,
      { 'make-ten': { best: Number.NaN, plays: -2, level: 0 } } as unknown as Record<
        string,
        GameStat
      >,
      {}
    );
    const row = rows.find((r) => r.id === 'make-ten');
    expect(row).toMatchObject({ best: 0, plays: 0, level: 1 });
  });
});

describe('summarizeGrowth', () => {
  const rows = buildGrowthRows(
    META,
    {
      'math-challenge': { best: 90, plays: 4, level: 3 },
      'make-ten': { best: 60, plays: 2, level: 2 },
      'tone-slide': { best: 71, plays: 1, level: 1 },
    },
    {}
  );

  it('统计玩过几个、总共几局、平均最高分（四舍五入）', () => {
    const s = summarizeGrowth(rows);
    expect(s).toMatchObject({ played: 3, total: 4, plays: 7, bestSum: 221, avgBest: 74 });
  });

  it('学科按行顺序里第一次出现的顺序排列', () => {
    const s = summarizeGrowth(rows);
    expect(s.subjects.map((x) => x.subject)).toEqual(['数学', '语文', '英语']);
    expect(s.subjects[0]).toEqual({ subject: '数学', played: 2, total: 2, plays: 6 });
    expect(s.subjects[1]).toEqual({ subject: '语文', played: 1, total: 1, plays: 1 });
    expect(s.subjects[2]).toEqual({ subject: '英语', played: 0, total: 1, plays: 0 });
  });
});

describe('filterGrowthRows', () => {
  const rows = buildGrowthRows(
    META,
    {
      'math-challenge': { best: 90, plays: 4, level: 3 },
      'tone-slide': { best: 71, plays: 1, level: 1 },
    },
    {}
  );

  it('按学科筛选', () => {
    expect(filterGrowthRows(rows, '数学', false).map((r) => r.id)).toEqual([
      'math-challenge',
      'make-ten',
    ]);
  });

  it('只看玩过的会同时按学科和局数过滤', () => {
    expect(filterGrowthRows(rows, '数学', true).map((r) => r.id)).toEqual(['math-challenge']);
    expect(filterGrowthRows(rows, 'all', true).map((r) => r.id)).toEqual([
      'math-challenge',
      'tone-slide',
    ]);
  });
});

describe('trendLabel', () => {
  it('五种说法各自对应一种状态', () => {
    const rows = buildGrowthRows(
      META,
      {
        'math-challenge': { best: 92, plays: 3, level: 2 },
        'make-ten': { best: 50, plays: 2, level: 1 },
        'word-match': { best: 80, plays: 2, level: 1 },
        'tone-slide': { best: 60, plays: 1, level: 1 },
      },
      {
        'math-challenge': [40, 60, 92],
        'make-ten': [70, 50],
        'word-match': [80, 80],
        'tone-slide': [60],
      }
    );
    const byId = (id: string) => trendLabel(rows.find((r) => r.id === id)!);
    expect(byId('math-challenge')).toBe('比上次高 32 分');
    expect(byId('make-ten')).toBe('比上次低 20 分');
    expect(byId('word-match')).toBe('和上次一样');
    expect(byId('tone-slide')).toBe('第一次成绩');
  });

  it('没玩过就是还没玩过', () => {
    const rows = buildGrowthRows([META[0]], {}, {});
    expect(trendLabel(rows[0])).toBe('还没玩过');
  });
});
