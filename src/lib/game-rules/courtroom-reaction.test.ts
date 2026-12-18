import { describe, expect, it } from 'vitest';
import {
  COURT_LEVELS,
  COURT_TIME,
  ENTRIES,
  REASONS,
  buildCourtRun,
  courtConfig,
  courtOrderLine,
  normalizeCourtLevel,
  reasonById,
} from '@/lib/game-rules/courtroom-reaction';

describe('courtroom-reaction 规则层', () => {
  it('同种子出同一份卷宗，换种子换卷宗', () => {
    const a = buildCourtRun(4242, 2);
    const b = buildCourtRun(4242, 2);
    const c = buildCourtRun(4243, 2);
    expect(b.map((r) => r.id)).toEqual(a.map((r) => r.id));
    expect(c.map((r) => r.id)).not.toEqual(a.map((r) => r.id));
  });

  it('三档的堂数与法槌数符合设定', () => {
    expect(COURT_LEVELS.map((c) => c.goal)).toEqual([6, 8, 10]);
    expect(COURT_LEVELS.map((c) => c.gavels)).toEqual([4, 4, 3]);
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildCourtRun(77, lv);
      expect(rounds).toHaveLength(courtConfig(lv).goal);
    }
  });

  it('每一堂的台词都是固定模板，不提前剧透结论', () => {
    const rounds = buildCourtRun(2026, 3);
    rounds.forEach((r, i) => {
      expect(r.orderLine).toBe(courtOrderLine(i));
      expect(r.orderLine).toContain('第 ' + (i + 1) + ' 堂');
      expect(r.orderLine).not.toContain(r.tip.slice(0, 6));
      expect(r.orderLine).not.toContain(r.text);
    });
  });

  it('病句给三个病因选项且答案在其中，通顺句不给选项', () => {
    const rounds = buildCourtRun(999, 3);
    let badCount = 0;
    for (const r of rounds) {
      if (!r.bad) {
        expect(r.options).toEqual([]);
        expect(r.answerIndex).toBe(-1);
        continue;
      }
      badCount += 1;
      expect(r.options).toHaveLength(3);
      expect(new Set(r.options).size).toBe(3);
      expect(r.answerIndex).toBeGreaterThanOrEqual(0);
      expect(r.answerIndex).toBeLessThan(3);
      const picked = r.options[r.answerIndex];
      const source = ENTRIES.find((e) => e.id === r.id);
      expect(source?.reason).toBe(picked);
    }
    expect(badCount).toBeGreaterThanOrEqual(3);
  });

  it('局内不重复开庭，且只用当前档位以内的句子', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const seed of [1, 42, 2026]) {
        const rounds = buildCourtRun(seed, lv);
        expect(new Set(rounds.map((r) => r.id)).size).toBe(rounds.length);
        for (const r of rounds) {
          const source = ENTRIES.find((e) => e.id === r.id);
          expect(source).toBeDefined();
          expect(source!.level).toBeLessThanOrEqual(lv);
        }
      }
    }
  });

  it('卷宗库：id 唯一，病句必带病因，通顺句不带', () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(ENTRIES.map((e) => e.id)).size).toBe(ENTRIES.length);
    const reasonIds = REASONS.map((r) => r.id);
    expect(new Set(reasonIds).size).toBe(REASONS.length);
    expect(REASONS).toHaveLength(5);
    for (const e of ENTRIES) {
      expect(e.tip.length).toBeGreaterThan(6);
      expect(e.text.length).toBeGreaterThan(4);
      if (e.bad) {
        expect(e.reason).toBeDefined();
        expect(reasonIds).toContain(e.reason);
        expect(reasonById(e.reason!).label.length).toBeGreaterThan(2);
      } else {
        expect(e.reason).toBeUndefined();
      }
    }
    expect(ENTRIES.filter((e) => e.bad).length).toBeGreaterThanOrEqual(15);
  });

  it('每档都有通顺句和病句两种题型可出', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildCourtRun(20261219 + lv, lv);
      expect(rounds.some((r) => r.bad)).toBe(true);
    }
    const okSeeds = [11, 22, 33, 44, 55, 66, 77, 88, 99, 111, 222, 333];
    const anyOk = okSeeds.some((seed) => buildCourtRun(seed, 2).some((r) => !r.bad));
    expect(anyOk).toBe(true);
  });

  it('档位钳制与庭审时限', () => {
    expect(normalizeCourtLevel(undefined)).toBe(1);
    expect(normalizeCourtLevel(0)).toBe(1);
    expect(normalizeCourtLevel(2.7)).toBe(2);
    expect(normalizeCourtLevel(9)).toBe(3);
    expect(COURT_TIME).toBeGreaterThan(0);
  });
});
