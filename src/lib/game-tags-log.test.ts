import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearTagMisses,
  recordTagMisses,
  TAG_MISS_KEY,
  weeklyTopTags,
  windowStart,
} from './game-tags-log';

const DAY = 24 * 3600 * 1000;
const NOW = new Date('2026-12-20T10:00:00+08:00').getTime();

function ans(ok: boolean, tag?: string) {
  return { q: 1, ok, ms: 1200, streak: 0, tag };
}

beforeEach(() => {
  localStorage.clear();
  clearTagMisses();
});

describe('本周错题流水', () => {
  it('只记答错且带题型的题', () => {
    recordTagMisses(
      'tone-detective',
      [ans(true, '第 1 声'), ans(false, '第 3 声'), ans(false)],
      NOW
    );
    const rows = weeklyTopTags(NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ gameId: 'tone-detective', tag: '第 3 声', wrong: 1 });
  });

  it('同一局里同类错两次，合成一条错 2 次', () => {
    recordTagMisses(
      'tone-detective',
      [ans(false, '第 3 声'), ans(false, '第 3 声'), ans(true, '第 3 声')],
      NOW
    );
    const rows = weeklyTopTags(NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].wrong).toBe(2);
    expect(rows[0].days).toBe(1);
  });

  it('两局同一类累加，摊在两局里', () => {
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], NOW - 2 * DAY);
    recordTagMisses('tone-detective', [ans(false, '第 3 声'), ans(false, '第 3 声')], NOW);
    const rows = weeklyTopTags(NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0].wrong).toBe(3);
    expect(rows[0].days).toBe(2);
  });

  it('不同游戏同一类题型分开算', () => {
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], NOW);
    recordTagMisses('pinyin-spell', [ans(false, '第 3 声')], NOW);
    const rows = weeklyTopTags(NOW);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.gameId).sort()).toEqual(['pinyin-spell', 'tone-detective']);
  });

  it('超过 7 天的流水不算，读取时也不会被删', () => {
    localStorage.setItem(
      TAG_MISS_KEY,
      JSON.stringify([{ gameId: 'tone-detective', tag: '第 1 声', wrong: 9, at: NOW - 8 * DAY }])
    );
    expect(weeklyTopTags(NOW)).toEqual([]);
    expect(weeklyTopTags(NOW - 0.5 * DAY)).toHaveLength(0);
    expect(weeklyTopTags(NOW - 0.5 * DAY, 5)).toEqual([]);
  });

  it('落账时顺手清掉过期流水', () => {
    localStorage.setItem(
      TAG_MISS_KEY,
      JSON.stringify([{ gameId: 'tone-detective', tag: '第 1 声', wrong: 9, at: NOW - 8 * DAY }])
    );
    recordTagMisses('number-hop', [ans(false, '十以内')], NOW);
    const raw = JSON.parse(localStorage.getItem(TAG_MISS_KEY) ?? '[]') as { gameId: string }[];
    expect(raw).toHaveLength(1);
    expect(raw[0].gameId).toBe('number-hop');
  });

  it('取错得最多的三类，其余挤掉', () => {
    recordTagMisses('tone-detective', [ans(false, '第 1 声'), ans(false, '第 1 声')], NOW);
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], NOW);
    recordTagMisses('number-hop', [ans(false, '二十以内')], NOW);
    recordTagMisses('money-shop', [ans(false, '元角一起找')], NOW);
    const rows = weeklyTopTags(NOW, 3);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ tag: '第 1 声', wrong: 2 });
    expect(rows.map((r) => r.tag)).not.toContain('元角一起找');
  });

  it('没有流水时是空数组', () => {
    expect(weeklyTopTags(NOW)).toEqual([]);
    expect(windowStart(NOW)).toBe(NOW - 7 * DAY);
  });

  it('存了坏数据也不崩', () => {
    localStorage.setItem(TAG_MISS_KEY, '{not json');
    expect(weeklyTopTags(NOW)).toEqual([]);
    recordTagMisses('tone-detective', [ans(false, '第 3 声')], NOW);
    expect(weeklyTopTags(NOW)).toHaveLength(1);
  });
});
