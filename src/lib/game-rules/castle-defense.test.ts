import { describe, expect, it } from 'vitest';
import {
  DEFENSE_BASE_SCORE,
  DEFENSE_LEVELS,
  DEFENSE_MONSTERS,
  DEFENSE_PERFECT_BONUS,
  DEFENSE_STREAK_BONUS,
  DEFENSE_WIN_WALL_BONUS,
  MAX_DEFENSE_ACTIONS,
  buildDefenseRun,
  defenseConfig,
  normalizeDefenseLevel,
} from './castle-defense';

/** 把题面里的算式解析回来，验证答案自洽。 */
function evalText(text: string): number {
  const m = text.match(/^(\d+) ([+\u2212×÷]) (\d+) = \?$/);
  if (!m) throw new Error('题面格式不对：' + text);
  const a = Number(m[1]);
  const b = Number(m[3]);
  switch (m[2]) {
    case '+':
      return a + b;
    case '\u2212':
      return a - b;
    case '×':
      return a * b;
    default:
      return a / b;
  }
}

describe('castle-defense 规则层', () => {
  it('同一种子出的怪一模一样，换种子就换一批', () => {
    const a = buildDefenseRun(4242, 2);
    const b = buildDefenseRun(4242, 2);
    const c = buildDefenseRun(4243, 2);
    expect(a).toEqual(b);
    expect(a.map((w) => w.question.text)).not.toEqual(c.map((w) => w.question.text));
  });

  it('三档的波数与城墙数对得上', () => {
    expect(DEFENSE_LEVELS.map((l) => l.goal)).toEqual([8, 10, 12]);
    expect(DEFENSE_LEVELS.map((l) => l.walls)).toEqual([4, 3, 3]);
    for (const lv of [1, 2, 3] as const) {
      const cfg = defenseConfig(lv);
      const waves = buildDefenseRun(7, lv);
      expect(waves.length).toBe(cfg.goal);
      expect(waves.map((w) => w.id)).toEqual(Array.from({ length: cfg.goal }, (_, i) => i + 1));
    }
  });

  it('每波四个炮位、互不重复、含正确答案、下标指得到', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const wave of buildDefenseRun(99, lv)) {
        const q = wave.question;
        expect(q.options.length).toBe(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options.every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
        expect(q.options[q.answerIndex]).toBe(q.answer);
        expect(q.options).toContain(q.answer);
      }
    }
  });

  it('题面算出来就等于答案（四则都对得上）', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const seed of [1, 2, 3, 11, 2026]) {
        for (const wave of buildDefenseRun(seed, lv)) {
          expect(evalText(wave.question.text)).toBe(wave.question.answer);
        }
      }
    }
  });

  it('同一局里不重复出同一道题，点单话术只提波次和怪物', () => {
    for (const lv of [1, 2, 3] as const) {
      const waves = buildDefenseRun(2026, lv);
      const texts = waves.map((w) => w.question.text);
      expect(new Set(texts).size).toBe(texts.length);
      for (const wave of waves) {
        expect(wave.orderLine).toContain('第 ' + wave.id + ' 波');
        expect(wave.orderLine).toContain(wave.monster);
        expect(DEFENSE_MONSTERS).toContain(wave.monster as (typeof DEFENSE_MONSTERS)[number]);
      }
    }
  });

  it('最坏情况下用掉的炮数不会超过服务端上限，档位会钳制', () => {
    expect(MAX_DEFENSE_ACTIONS).toBeGreaterThanOrEqual(12 * 1.5);
    expect(normalizeDefenseLevel(0)).toBe(1);
    expect(normalizeDefenseLevel(9)).toBe(3);
    expect(normalizeDefenseLevel(undefined)).toBe(1);
    expect(normalizeDefenseLevel(2.7)).toBe(2);
    expect(DEFENSE_BASE_SCORE).toBe(12);
    expect(DEFENSE_STREAK_BONUS).toBe(2);
    expect(DEFENSE_PERFECT_BONUS).toBe(8);
    expect(DEFENSE_WIN_WALL_BONUS).toBe(10);
  });
});
