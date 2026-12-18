import { describe, expect, it } from 'vitest';
import {
  BEAT_LEVELS,
  MAX_BEAT_ACTIONS,
  beatConfig,
  buildBeatRun,
  normalizeBeatLevel,
} from '@/lib/game-rules/beat-math';

function solve(text: string): number {
  const m = text.match(/^(\d+) (.) (\d+) = \?$/);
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
    case '÷':
      return a / b;
    default:
      throw new Error('未知运算符：' + m[2]);
  }
}

describe('节拍算数规则', () => {
  it('同种子同题，异种子不同题', () => {
    const a = buildBeatRun(2026, 1);
    const b = buildBeatRun(2026, 1);
    const c = buildBeatRun(2027, 1);
    expect(a.map((r) => r.text)).toEqual(b.map((r) => r.text));
    expect(a.map((r) => r.text)).not.toEqual(c.map((r) => r.text));
  });

  it('三档拍数、踩空次数与每拍时长', () => {
    expect(BEAT_LEVELS.map((l) => l.goal)).toEqual([8, 10, 12]);
    expect(BEAT_LEVELS.map((l) => l.misses)).toEqual([3, 3, 2]);
    expect(BEAT_LEVELS.map((l) => l.msPerBeat)).toEqual([4000, 3500, 3000]);
    [1, 2, 3].forEach((lv) => {
      expect(buildBeatRun(777, lv)).toHaveLength(beatConfig(lv).goal);
    });
  });

  it('每拍题面自洽，答案就是要敲的个位', () => {
    [1, 2, 3].forEach((lv) => {
      for (const seed of [1, 42, 2026, 99999]) {
        for (const round of buildBeatRun(seed, lv)) {
          expect(solve(round.text)).toBe(round.answer);
          expect(round.digit).toBe(round.answer % 10);
          expect(round.digit).toBeGreaterThanOrEqual(0);
          expect(round.digit).toBeLessThanOrEqual(9);
        }
      }
    });
  });

  it('一局里题面不重复，每拍都带拍号提示', () => {
    const run = buildBeatRun(31337, 3);
    expect(new Set(run.map((r) => r.text)).size).toBe(run.length);
    run.forEach((round, i) => {
      expect(round.id).toBe(i + 1);
      expect(round.orderLine).toContain('第 ' + round.id + ' 拍');
      expect(round.orderLine).not.toContain(String(round.answer));
    });
  });

  it('学徒档只出 20 以内，夜场档出两位数乘除', () => {
    const easy = buildBeatRun(2026, 1);
    expect(easy.every((r) => r.answer <= 18)).toBe(true);
    const hard = buildBeatRun(2026, 3);
    expect(hard.every((r) => r.answer >= 2)).toBe(true);
    const ops = new Set(hard.map((r) => r.text.match(/^\d+ (.) /)![1]));
    expect([...ops].some((op) => op === '×' || op === '÷')).toBe(true);
  });

  it('动作上限够用，档位越界被钳制', () => {
    expect(MAX_BEAT_ACTIONS).toBeGreaterThanOrEqual(12 * 11);
    expect(normalizeBeatLevel(0)).toBe(1);
    expect(normalizeBeatLevel(2.9)).toBe(2);
    expect(normalizeBeatLevel(9)).toBe(3);
    expect(normalizeBeatLevel(undefined)).toBe(1);
  });
});
