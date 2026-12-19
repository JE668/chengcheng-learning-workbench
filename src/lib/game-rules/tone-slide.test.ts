import { describe, expect, it } from 'vitest';
import {
  TONE_CARDS,
  TONE_LEVELS,
  TONE_MARKS,
  buildToneRun,
  normalizeToneLevel,
  toneById,
} from '@/lib/game-rules/tone-slide';

describe('tone-slide 规则层', () => {
  it('同一个种子出同一套题，换种子通常换题', () => {
    const a = buildToneRun(1234, 2).map((r) => r.card.id);
    const b = buildToneRun(1234, 2).map((r) => r.card.id);
    const c = buildToneRun(9999, 2).map((r) => r.card.id);
    expect(a).toEqual(b);
    expect(a.join()).not.toBe(c.join());
  });

  it('三档各出 goal 张牌，且不重复', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = TONE_LEVELS[lv - 1];
      const rounds = buildToneRun(88, lv);
      expect(rounds).toHaveLength(cfg.goal);
      const ids = rounds.map((r) => r.card.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('题目只给汉字、词语和 emoji，不把拼音写进题干', () => {
    for (const round of buildToneRun(2026, 3)) {
      expect(round.prompt).toContain(round.card.char);
      expect(round.prompt).toContain(round.card.word);
      expect(round.prompt).not.toContain(round.card.base);
      expect(round.prompt).not.toContain(TONE_MARKS[round.card.tone]);
    }
  });

  it('大师档至少三张牌是同一个音节，四声对比更明显', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rounds = buildToneRun(seed, 3);
      const counts = new Map<string, number>();
      for (const r of rounds) counts.set(r.card.base, (counts.get(r.card.base) ?? 0) + 1);
      expect(Math.max(...counts.values())).toBeGreaterThanOrEqual(3);
    }
  });

  it('牌库里四个声调都有，且 id 唯一', () => {
    const tones = new Set(TONE_CARDS.map((c) => c.tone));
    expect([...tones].sort()).toEqual([1, 2, 3, 4]);
    const ids = TONE_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const card of TONE_CARDS) {
      expect(card.base).toMatch(/^[a-z]+$/);
      expect(card.word).toContain(card.char);
      expect(toneById(card.id)).toBe(card);
    }
  });

  it('关卡数越界时钳制到 1~3', () => {
    expect(normalizeToneLevel(undefined)).toBe(1);
    expect(normalizeToneLevel(0)).toBe(1);
    expect(normalizeToneLevel(2.7)).toBe(2);
    expect(normalizeToneLevel(9)).toBe(3);
  });
});
