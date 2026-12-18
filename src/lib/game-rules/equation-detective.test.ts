import { describe, it, expect } from 'vitest';
import {
  EQ_BASE_SCORE,
  EQ_LEVELS,
  EQ_PERFECT_BONUS,
  EQ_STREAK_BONUS,
  EQ_WIN_MISS_BONUS,
  MAX_EQ_ACTIONS,
  buildEqRun,
  eqConfig,
  normalizeEqLevel,
} from '@/lib/game-rules/equation-detective';

const OPS: Record<string, (a: number, b: number) => number> = {
  '+': (a, b) => a + b,
  '−': (a, b) => a - b,
  '×': (a, b) => a * b,
};

function parse(text: string) {
  const m = text.match(/^(\d+) ([+−×]) (\d+) = (\d+)$/);
  expect(m).not.toBeNull();
  return {
    a: Number(m![1]),
    op: m![2],
    b: Number(m![3]),
    shown: Number(m![4]),
  };
}

describe('算式侦探 equation-detective', () => {
  it('同种子出同一批案子，换种子换一批', () => {
    const a = buildEqRun(4242, 1);
    const b = buildEqRun(4242, 1);
    const c = buildEqRun(4243, 1);
    expect(a.map((r) => r.lines.map((l) => l.text).join('|'))).toEqual(
      b.map((r) => r.lines.map((l) => l.text).join('|'))
    );
    expect(a[0].lines[0].text).not.toBe(c[0].lines[0].text);
  });

  it('三档的案子数、提醒与步骤数都对得上', () => {
    expect(EQ_LEVELS.map((c) => c.cases)).toEqual([6, 8, 10]);
    expect(EQ_LEVELS.map((c) => c.misses)).toEqual([3, 3, 2]);
    expect(EQ_LEVELS.map((c) => c.steps)).toEqual([3, 4, 5]);
    for (const lv of [1, 2, 3] as const) {
      const run = buildEqRun(2026, lv);
      expect(run).toHaveLength(EQ_LEVELS[lv - 1].cases);
      for (const item of run) expect(item.lines).toHaveLength(EQ_LEVELS[lv - 1].steps);
    }
  });

  it('每案有且只有一处错行，错行的真值能对上', () => {
    for (const lv of [1, 2, 3] as const) {
      const cap = EQ_LEVELS[lv - 1].cap;
      for (const item of buildEqRun(2026, lv)) {
        expect(item.wrongIndex).toBeGreaterThanOrEqual(0);
        expect(item.wrongIndex).toBeLessThan(item.lines.length);
        let prevShown: number | null = null;
        item.lines.forEach((line, i) => {
          const p = parse(line.text);
          if (prevShown !== null) expect(p.a).toBe(prevShown);
          const truth = OPS[p.op](p.a, p.b);
          expect(truth).toBeGreaterThanOrEqual(0);
          expect(truth).toBeLessThanOrEqual(cap);
          if (i === item.wrongIndex) {
            expect(p.shown).not.toBe(truth);
            expect(item.truth).toBe(truth);
          } else {
            expect(p.shown).toBe(truth);
            expect(line.value).toBe(p.shown);
          }
          prevShown = p.shown;
        });
      }
    }
  });

  it('学徒档只出两位数以内的加减，伙计档会出现乘法', () => {
    for (const item of buildEqRun(2026, 1)) {
      for (const line of item.lines) {
        const p = parse(line.text);
        expect(p.op).not.toBe('×');
        expect(p.shown).toBeLessThanOrEqual(99);
      }
    }
    const lv2 = buildEqRun(2026, 2);
    expect(lv2.some((item) => item.lines.some((l) => l.text.includes('×')))).toBe(true);
  });

  it('局内案子不重复，台词只有案号', () => {
    for (const lv of [1, 2, 3] as const) {
      const run = buildEqRun(2026, lv);
      const keys = run.map((r) => r.lines.map((l) => l.text).join('|'));
      expect(new Set(keys).size).toBe(keys.length);
      for (const item of run) {
        expect(item.orderLine).toContain('第 ' + item.id + ' 案');
        expect(item.orderLine.match(/\d+/g)).toEqual([String(item.id)]);
      }
    }
  });

  it('步数上限与档位钳制', () => {
    expect(MAX_EQ_ACTIONS).toBeGreaterThanOrEqual(EQ_LEVELS[2].cases * EQ_LEVELS[2].steps);
    expect(normalizeEqLevel(undefined)).toBe(1);
    expect(normalizeEqLevel(0)).toBe(1);
    expect(normalizeEqLevel(2.7)).toBe(2);
    expect(normalizeEqLevel(9)).toBe(3);
    expect(eqConfig(3).title).toBe('算式审计科');
    expect(EQ_BASE_SCORE + EQ_STREAK_BONUS + EQ_PERFECT_BONUS + EQ_WIN_MISS_BONUS).toBe(30);
  });
});
