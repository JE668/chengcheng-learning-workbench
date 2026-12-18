// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MATCH_LEVELS,
  MATCH_WORDS,
  buildMatchRun,
  matchLevelConfig,
  normalizeMatchLevel,
} from '@/lib/game-rules/word-match';

describe('听音取词牌规则层', () => {
  it('同一种子生成的单子完全一致，换种子会变', () => {
    const a = buildMatchRun(1234, 2).map((r) => r.entry.id);
    const b = buildMatchRun(1234, 2).map((r) => r.entry.id);
    const c = buildMatchRun(4321, 2).map((r) => r.entry.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('三档的单数、牌数与掉牌次数按关卡递进', () => {
    for (let lv = 1; lv <= 3; lv++) {
      const cfg = MATCH_LEVELS[lv - 1];
      const rounds = buildMatchRun(55, lv);
      expect(rounds.length).toBe(cfg.goal);
      expect(matchLevelConfig(lv)).toBe(cfg);
      for (const r of rounds) expect(r.cards.length).toBe(cfg.options);
    }
    expect(MATCH_LEVELS.map((c) => c.options)).toEqual([4, 5, 6]);
  });

  it('每单架子都含答案牌、下标指向答案、中文不重复', () => {
    const rounds = buildMatchRun(888, 3);
    for (const r of rounds) {
      expect(r.cards[r.answer].zh).toBe(r.entry.zh);
      expect(r.cards.filter((c) => c.zh === r.entry.zh)).toHaveLength(1);
      const zh = r.cards.map((c) => c.zh);
      expect(new Set(zh).size).toBe(zh.length);
      expect(r.cards.map((c) => c.id)).toEqual(zh.map((_, i) => i));
    }
  });

  it('一局内不会重复同一个词；点单台词带单号且不写英文', () => {
    const rounds = buildMatchRun(2027, 2);
    const ids = rounds.map((r) => r.entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    rounds.forEach((r, i) => {
      expect(r.orderLine).toContain('第 ' + (i + 1) + ' 单');
      expect(r.orderLine).not.toContain(r.entry.en);
    });
  });

  it('词表 id / 中文 / emoji 唯一', () => {
    expect(new Set(MATCH_WORDS.map((w) => w.id)).size).toBe(MATCH_WORDS.length);
    expect(new Set(MATCH_WORDS.map((w) => w.zh)).size).toBe(MATCH_WORDS.length);
    expect(new Set(MATCH_WORDS.map((w) => w.emoji)).size).toBe(MATCH_WORDS.length);
  });

  it('关卡号被钳制在 1..3', () => {
    expect(normalizeMatchLevel(undefined)).toBe(1);
    expect(normalizeMatchLevel(-2)).toBe(1);
    expect(normalizeMatchLevel(2.2)).toBe(2);
    expect(normalizeMatchLevel(7)).toBe(3);
  });
});
