import { describe, it, expect } from 'vitest';
import { games } from '@/lib/moko';
import {
  CATALOG_SUBJECTS,
  filterCatalog,
  normalizeQuery,
  recentPlayed,
  subjectCounts,
  STORY_CAPTURE_ID,
  tagPracticeHref,
  titleForGame,
  type CatalogGame,
} from './game-catalog';

const g = (id: string, subject: string, extra: Partial<CatalogGame> = {}): CatalogGame => ({
  id,
  title: id,
  subject,
  difficulty: '3 档',
  desc: '玩法简介',
  img: '/moko/lemei.webp',
  ...extra,
});

const LIST: CatalogGame[] = [
  g('math-challenge', '数学', { title: '计算挑战', desc: '按电池算加减' }),
  g('sudoku-isle', '数学', { title: '数独小岛', desc: '填 4x4 宫格', difficulty: '3 档填数' }),
  g('tone-detective', '语文', { title: '声调烤炉', desc: '听一听选声调' }),
  g('word-bake', '英语', { title: '单词烘焙房', desc: '拼 Word 字母' }),
];

describe('乐园目录 · 学科计数', () => {
  it('「全部」是总数，每科各自计数', () => {
    const c = subjectCounts(LIST);
    expect(c['全部']).toBe(4);
    expect(c['数学']).toBe(2);
    expect(c['语文']).toBe(1);
    expect(c['英语']).toBe(1);
    expect(c['科学']).toBe(0);
    expect(c['专注']).toBe(0);
  });

  it('目录里的学科都在固定顺序里，真实 47 个游戏的计数加起来等于总数', () => {
    const real = games.filter((x) => x.id !== 'hanzi-signshop');
    expect(real.length).toBe(46);
    for (const x of real) expect(CATALOG_SUBJECTS).toContain(x.subject as never);
    const c = subjectCounts(real.map((x) => g(x.id, x.subject)));
    const sum = CATALOG_SUBJECTS.filter((s) => s !== '全部').reduce((acc, s) => acc + c[s], 0);
    expect(sum).toBe(real.length);
  });
});

describe('乐园目录 · 筛选', () => {
  it('不筛时原样返回全部，顺序不变', () => {
    expect(filterCatalog(LIST, '全部', '').map((x) => x.id)).toEqual(LIST.map((x) => x.id));
    expect(filterCatalog(LIST, '全部', '   ').map((x) => x.id)).toEqual(LIST.map((x) => x.id));
  });

  it('按学科筛只留该科', () => {
    expect(filterCatalog(LIST, '数学', '').map((x) => x.id)).toEqual([
      'math-challenge',
      'sudoku-isle',
    ]);
    expect(filterCatalog(LIST, '科学', '')).toEqual([]);
  });

  it('关键词匹配标题 / 简介 / 难度 / id，忽略大小写和首尾空格', () => {
    expect(filterCatalog(LIST, '全部', '声调').map((x) => x.id)).toEqual(['tone-detective']);
    expect(filterCatalog(LIST, '全部', '  宫格 ').map((x) => x.id)).toEqual(['sudoku-isle']);
    expect(filterCatalog(LIST, '全部', 'word').map((x) => x.id)).toEqual(['word-bake']);
    expect(filterCatalog(LIST, '全部', 'SUDOKU').map((x) => x.id)).toEqual(['sudoku-isle']);
    expect(filterCatalog(LIST, '全部', '3 档').length).toBe(4);
    expect(filterCatalog(LIST, '全部', '填数').map((x) => x.id)).toEqual(['sudoku-isle']);
    expect(filterCatalog(LIST, '全部', '数').map((x) => x.id)).toEqual([
      'math-challenge',
      'sudoku-isle',
    ]);
  });

  it('学科和关键词一起生效，不匹配时返回空数组', () => {
    expect(filterCatalog(LIST, '数学', '声调')).toEqual([]);
    expect(filterCatalog(LIST, '语文', '声调').map((x) => x.id)).toEqual(['tone-detective']);
  });

  it('normalizeQuery 去空格转小写', () => {
    expect(normalizeQuery('  Word ')).toBe('word');
  });
});

const run = (gameId: string, score: number, at: number) => ({
  gameId,
  correct: 3,
  total: 5,
  score,
  at,
});

describe('乐园目录 · 接着玩', () => {
  it('倒着取、同一游戏只留最新一条、跳过不认识的 id', () => {
    const entries = [
      run('math-challenge', 40, 1000),
      run('story-capture', 10, 1100),
      run('tone-detective', 60, 1200),
      run('math-challenge', 88, 1300),
      run('ghost-game', 99, 1400),
      run('word-bake', 70, 1500),
    ];
    const out = recentPlayed(entries, LIST, 4);
    expect(out.map((r) => r.game.id)).toEqual(['word-bake', 'math-challenge', 'tone-detective']);
    expect(out[1].score).toBe(88);
    expect(out[1].game.title).toBe('计算挑战');
    expect(out[0].correct).toBe(3);
  });

  it('limit 限制条数，limit <= 0 或没有流水时返回空数组', () => {
    const entries = [
      run('math-challenge', 1, 1),
      run('tone-detective', 2, 2),
      run('word-bake', 3, 3),
    ];
    expect(recentPlayed(entries, LIST, 2).map((r) => r.game.id)).toEqual([
      'word-bake',
      'tone-detective',
    ]);
    expect(recentPlayed(entries, LIST, 0)).toEqual([]);
    expect(recentPlayed([], LIST, 4)).toEqual([]);
  });
});

describe('乐园目录 · 没玩过', () => {
  const played = new Set(['math-challenge']);

  it('开了没玩过开关才跳过已玩的', () => {
    const opts = { unplayedOnly: true, played };
    expect(filterCatalog(LIST, '全部', '', opts).map((x) => x.id)).toEqual([
      'sudoku-isle',
      'tone-detective',
      'word-bake',
    ]);
    expect(filterCatalog(LIST, '全部', '', { unplayedOnly: false, played }).length).toBe(4);
    expect(filterCatalog(LIST, '全部', '', { unplayedOnly: true }).length).toBe(4);
  });

  it('和学科 / 关键词叠加', () => {
    const opts = { unplayedOnly: true, played };
    expect(filterCatalog(LIST, '数学', '', opts).map((x) => x.id)).toEqual(['sudoku-isle']);
    expect(filterCatalog(LIST, '全部', '声调', opts).map((x) => x.id)).toEqual(['tone-detective']);
    expect(filterCatalog(LIST, '数学', '挑战', opts)).toEqual([]);
  });
});

describe('乐园目录 · 今天先练这个的落点', () => {
  it('能在练习局重排题目的游戏带上 focus 参数', () => {
    expect(tagPracticeHref('tone-detective', '第 3 声')).toEqual({
      href: '/games/tone-detective?focus=' + encodeURIComponent('第 3 声'),
      focused: true,
    });
  });

  it('故事答题去故事题练习页', () => {
    expect(tagPracticeHref(STORY_CAPTURE_ID, '表内乘法')).toEqual({
      href: '/story/practice?tag=' + encodeURIComponent('表内乘法'),
      focused: true,
    });
  });

  it('不能重排题目的游戏退回那一关本身', () => {
    expect(tagPracticeHref('schulte', '专注')).toEqual({ href: '/games/schulte', focused: false });
  });

  it('按 id 找标题，故事答题给中文名，不认识的退回 id', () => {
    expect(titleForGame(LIST, 'sudoku-isle')).toBe('数独小岛');
    expect(titleForGame(LIST, STORY_CAPTURE_ID)).toBe('捕捉萌可');
    expect(titleForGame(LIST, 'ghost-game')).toBe('ghost-game');
  });
});
