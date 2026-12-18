import { describe, it, expect } from 'vitest';
import {
  angleGap,
  buildClockRun,
  CLOCK_LEVELS,
  cnNumber,
  hourHandDeg,
  minuteHandDeg,
  normalizeClockLevel,
  spokenTime,
} from '@/lib/game-rules/clock-shop';

describe('clock-shop 规则层', () => {
  it('中文读数与口语时间', () => {
    expect(cnNumber(0)).toBe('零');
    expect(cnNumber(7)).toBe('七');
    expect(cnNumber(10)).toBe('十');
    expect(cnNumber(15)).toBe('十五');
    expect(cnNumber(20)).toBe('二十');
    expect(cnNumber(59)).toBe('五十九');
    expect(spokenTime(3, 0)).toBe('三点');
    expect(spokenTime(3, 30)).toBe('三点半');
    expect(spokenTime(9, 15)).toBe('九点一刻');
    expect(spokenTime(9, 45)).toBe('九点三刻');
    expect(spokenTime(12, 0)).toBe('十二点');
    expect(spokenTime(7, 20)).toBe('七点二十分');
  });

  it('指针角度：分针 6°/分，时针 30°/时 + 0.5°/分', () => {
    expect(minuteHandDeg(0)).toBe(0);
    expect(minuteHandDeg(30)).toBe(180);
    expect(minuteHandDeg(45)).toBe(270);
    expect(hourHandDeg(3, 0)).toBe(90);
    expect(hourHandDeg(3, 30)).toBe(105);
    expect(hourHandDeg(12, 0)).toBe(0);
    expect(hourHandDeg(12, 30)).toBe(15);
  });

  it('角度差走最短一边', () => {
    expect(angleGap(0, 10)).toBe(10);
    expect(angleGap(355, 5)).toBe(10);
    expect(angleGap(0, 180)).toBe(180);
    expect(angleGap(90, 270)).toBe(180);
  });

  it('同 seed 出同一批报修单，不同 seed 不一样', () => {
    const a = buildClockRun(2026, 1);
    const b = buildClockRun(2026, 1);
    expect(a.map((r) => r.hour + ':' + r.minute)).toEqual(b.map((r) => r.hour + ':' + r.minute));
    const c = buildClockRun(999, 3);
    const same = a.every((r, i) => r.hour === c[i].hour && r.minute === c[i].minute);
    expect(same).toBe(false);
  });

  it('三档的块数、分钟集合与容差都对得上', () => {
    expect(buildClockRun(7, 1)).toHaveLength(CLOCK_LEVELS[0].goal);
    expect(buildClockRun(7, 2)).toHaveLength(CLOCK_LEVELS[1].goal);
    expect(buildClockRun(7, 3)).toHaveLength(CLOCK_LEVELS[2].goal);
    for (const r of buildClockRun(7, 1)) expect([0, 30]).toContain(r.minute);
    for (const r of buildClockRun(7, 2)) expect([0, 15, 30, 45]).toContain(r.minute);
    for (const r of buildClockRun(7, 3)) expect(r.minute % 5).toBe(0);
    expect(buildClockRun(7, 1)[0].tolerance).toBe(6);
    expect(buildClockRun(7, 3)[0].tolerance).toBe(4);
  });

  it('同一局不重复同一个钟点，报修单带口语时间', () => {
    const rounds = buildClockRun(31, 3);
    const hours = rounds.map((r) => r.hour);
    expect(new Set(hours).size).toBe(hours.length);
    for (const r of rounds) {
      expect(r.spoken).toBe(spokenTime(r.hour, r.minute));
      expect(r.orderLine).toContain(r.spoken);
      expect(r.expectedHourDeg).toBe(hourHandDeg(r.hour, r.minute));
      expect(r.expectedMinuteDeg).toBe(minuteHandDeg(r.minute));
    }
  });

  it('等级钳制在 1..3', () => {
    expect(normalizeClockLevel(0)).toBe(1);
    expect(normalizeClockLevel(2)).toBe(2);
    expect(normalizeClockLevel(99)).toBe(3);
    expect(normalizeClockLevel(Number.NaN)).toBe(1);
  });
});
