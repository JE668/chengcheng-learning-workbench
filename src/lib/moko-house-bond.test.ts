import { describe, it, expect, beforeEach } from 'vitest';
import {
  BOND_CAPTURE_XP,
  BOND_GREET_XP,
  CAPTURE_GIFT_PREFIX,
  GREET_PREFIX,
  grantCaptureBond,
  greetMoko,
  lastGreetDay,
  localDayKey,
} from './moko-house-bond';
import { getMokoBond } from './moko-bond';

beforeEach(() => {
  localStorage.clear();
});

describe('萌可小屋 · 默契与每日问候', () => {
  it('localDayKey 用本地日期，补零', () => {
    expect(localDayKey(new Date(2026, 11, 20))).toBe('2026-12-20');
    expect(localDayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('第一次捕捉同一只萌可 +60 默契，重复捕捉不再加', () => {
    const g = grantCaptureBond('moko-a');
    expect(g?.gained).toBe(BOND_CAPTURE_XP);
    expect(getMokoBond('moko-a').xp).toBe(BOND_CAPTURE_XP);
    expect(localStorage.getItem(CAPTURE_GIFT_PREFIX + 'moko-a')).toBe('1');
    expect(grantCaptureBond('moko-a')).toBeNull();
    expect(getMokoBond('moko-a').xp).toBe(BOND_CAPTURE_XP);
  });

  it('空 key 不加默契', () => {
    expect(grantCaptureBond('')).toBeNull();
    expect(greetMoko('', '2026-12-20').gained).toBe(0);
  });

  it('每天第一次点它 +10 默契，同一天再点不再加', () => {
    const a = greetMoko('moko-b', '2026-12-20');
    expect(a.greeted).toBe(true);
    expect(a.gained).toBe(BOND_GREET_XP);
    expect(a.bond.xp).toBe(BOND_GREET_XP);
    expect(lastGreetDay('moko-b')).toBe('2026-12-20');
    const b = greetMoko('moko-b', '2026-12-20');
    expect(b.greeted).toBe(false);
    expect(b.gained).toBe(0);
    expect(b.bond.xp).toBe(BOND_GREET_XP);
    expect(localStorage.getItem(GREET_PREFIX + 'moko-b')).toBe('2026-12-20');
  });

  it('隔天又能再 +10，且和捕捉的默契累计在同一份记录里', () => {
    grantCaptureBond('moko-c');
    greetMoko('moko-c', '2026-12-20');
    greetMoko('moko-c', '2026-12-21');
    expect(getMokoBond('moko-c').xp).toBe(BOND_CAPTURE_XP + BOND_GREET_XP * 2);
    expect(getMokoBond('moko-c').plays).toBeGreaterThanOrEqual(3);
  });
});
