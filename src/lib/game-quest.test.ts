import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildQuest,
  dayKey,
  loadQuestDone,
  markQuestStage,
  nextQuestIndex,
  questBadgeCount,
  questComplete,
  questLink,
  QUEST_STAGE_COUNT,
} from './game-quest';

const LIST = [
  {
    id: 'hanzi-signshop',
    title: '汉字招牌铺',
    subject: '语文',
    mokoKey: 'curiousping',
    levels: [{ name: 'a', tag: 'a' }],
  },
  {
    id: 'typo-detective',
    title: '错字侦探',
    subject: '语文',
    mokoKey: 'curiousping',
    levels: [
      { name: 'a', tag: 'a' },
      { name: 'b', tag: 'b' },
    ],
  },
  {
    id: 'money-shop',
    title: '小小钱铺',
    subject: '数学',
    mokoKey: 'courageping',
    levels: [{ name: 'a', tag: 'a' }],
  },
  {
    id: 'make-ten',
    title: '凑十',
    subject: '数学',
    mokoKey: 'courageping',
    levels: [{ name: 'a', tag: 'a' }],
  },
  {
    id: 'word-bake',
    title: '单词烘焙房',
    subject: '英语',
    mokoKey: 'singping',
    levels: [{ name: 'a', tag: 'a' }],
  },
  {
    id: 'food-chain',
    title: '食物链',
    subject: '科学',
    mokoKey: 'wiseping',
    levels: [{ name: 'a', tag: 'a' }],
  },
  {
    id: 'schulte',
    title: '舒尔特方格',
    subject: '专注',
    mokoKey: 'lemei',
    levels: [{ name: 'a', tag: 'a' }],
  },
];

describe('game-quest', () => {
  beforeEach(() => window.localStorage.clear());

  it('同一天的路线永远一致，且与传入顺序无关', () => {
    const a = buildQuest('2026-12-20', LIST);
    const b = buildQuest('2026-12-20', [...LIST].reverse());
    expect(a.map((s) => s.gameId)).toEqual(b.map((s) => s.gameId));
    expect(a).toHaveLength(QUEST_STAGE_COUNT);
  });

  it('三关分属三个不同学科，且只从语文/数学/科学/英语里挑', () => {
    for (const day of ['2026-01-01', '2026-06-15', '2026-12-20', '2027-03-08']) {
      const stages = buildQuest(day, LIST);
      expect(new Set(stages.map((s) => s.subject)).size).toBe(QUEST_STAGE_COUNT);
      for (const s of stages) expect(['语文', '数学', '科学', '英语']).toContain(s.subject);
      expect(stages.map((s) => s.index)).toEqual([0, 1, 2]);
    }
  });

  it('相邻两天的路线不完全一样', () => {
    const a = buildQuest('2026-12-20', LIST)
      .map((s) => s.gameId)
      .join(',');
    const b = buildQuest('2026-12-21', LIST)
      .map((s) => s.gameId)
      .join(',');
    expect(a).not.toBe(b);
  });

  it('同一学科里多个游戏都能轮到（不是永远第一个）', () => {
    const zh = new Set<string>();
    for (let i = 1; i <= 28; i++) {
      const day = '2026-02-' + String(i).padStart(2, '0');
      const stage = buildQuest(day, LIST).find((s) => s.subject === '语文');
      if (stage) zh.add(stage.gameId);
    }
    expect(zh.size).toBe(2);
  });

  it('关卡表为空时返回空路线', () => {
    expect(buildQuest('2026-12-20', [])).toEqual([]);
  });

  it('关卡链接带上 quest 与 day', () => {
    expect(questLink('make-ten', '2026-12-20', 1)).toBe('/games/make-ten?quest=1&day=2026-12-20');
  });

  it('跑过的关卡逐条记下，重复记录不会变成两条', () => {
    expect(loadQuestDone('2026-12-20')).toEqual([]);
    expect(markQuestStage('2026-12-20', 1)).toEqual([1]);
    expect(markQuestStage('2026-12-20', 1)).toEqual([1]);
    expect(markQuestStage('2026-12-20', 0)).toEqual([0, 1]);
    expect(loadQuestDone('2026-12-20')).toEqual([0, 1]);
    expect(loadQuestDone('2026-12-21')).toEqual([]);
  });

  it('三关全跑完才发徽章，且只发一次', () => {
    markQuestStage('2026-12-20', 0);
    markQuestStage('2026-12-20', 1);
    expect(questComplete('2026-12-20')).toBe(false);
    expect(questBadgeCount()).toBe(0);
    markQuestStage('2026-12-20', 2);
    expect(questComplete('2026-12-20')).toBe(true);
    expect(questBadgeCount()).toBe(1);
    markQuestStage('2026-12-20', 2);
    expect(questBadgeCount()).toBe(1);
    markQuestStage('2026-12-21', 0);
    expect(questBadgeCount()).toBe(1);
  });

  it('下一站：返回第一个没跑的下标，跑完返回 -1', () => {
    expect(nextQuestIndex([])).toBe(0);
    expect(nextQuestIndex([0])).toBe(1);
    expect(nextQuestIndex([0, 2])).toBe(1);
    expect(nextQuestIndex([0, 1, 2])).toBe(-1);
  });

  it('坏数据不炸，按没跑过处理', () => {
    window.localStorage.setItem('cc:quest:v1', '{not json');
    expect(loadQuestDone('2026-12-20')).toEqual([]);
    window.localStorage.setItem(
      'cc:quest:v1',
      JSON.stringify({ days: { '2026-12-20': ['x', 2] }, badges: 'nope' })
    );
    expect(loadQuestDone('2026-12-20')).toEqual([2]);
    expect(questBadgeCount()).toBe(0);
  });

  it('dayKey 用本地日期，个位数补零', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-20');
  });
});
