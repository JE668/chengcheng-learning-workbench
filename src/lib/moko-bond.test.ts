import { describe, it, expect, beforeEach } from 'vitest';
import {
  MOKO_BOND_TIERS,
  bondStatus,
  bondXpForScore,
  getMokoBond,
  addMokoBond,
  mokoBondKey,
  mokoCheer,
} from './moko-bond';

describe('萌可默契 · 等级换算', () => {
  it('等级门槛单调递增，第一级从 0 开始', () => {
    expect(MOKO_BOND_TIERS[0].at).toBe(0);
    for (let i = 1; i < MOKO_BOND_TIERS.length; i++) {
      expect(MOKO_BOND_TIERS[i].level).toBe(i + 1);
      expect(MOKO_BOND_TIERS[i].at).toBeGreaterThan(MOKO_BOND_TIERS[i - 1].at);
      expect(MOKO_BOND_TIERS[i].title.length).toBeGreaterThan(0);
    }
  });

  it('bondStatus 在各门槛与满级处正确', () => {
    expect(bondStatus(0)).toMatchObject({ level: 1, title: '初识伙伴', pct: 0, maxed: false });
    const lv2 = bondStatus(100);
    expect(lv2.level).toBe(2);
    expect(lv2.pct).toBe(0);
    expect(bondStatus(279).level).toBe(2);
    expect(bondStatus(280).level).toBe(3);
    const maxed = bondStatus(1200);
    expect(maxed).toMatchObject({ level: 5, maxed: true, pct: 100, nextAt: null, toNext: 0 });
    expect(bondStatus(99999).level).toBe(5);
    expect(bondStatus(-5).xp).toBe(0);
    expect(bondStatus(Number.NaN).xp).toBe(0);
  });

  it('bondXpForScore 完成保底 10、单局封顶 310', () => {
    expect(bondXpForScore(0)).toBe(10);
    expect(bondXpForScore(-3)).toBe(10);
    expect(bondXpForScore(Number.NaN)).toBe(10);
    expect(bondXpForScore(100)).toBe(110);
    expect(bondXpForScore(10000)).toBe(310);
  });
});

describe('萌可默契 · localStorage', () => {
  beforeEach(() => localStorage.clear());

  it('addMokoBond 累加并按萌可分开存，跨越门槛时报告升级', () => {
    const first = addMokoBond('courageping', 100);
    expect(first.gained).toBe(100);
    expect(first.after.xp).toBe(100);
    expect(first.after.level).toBe(2);
    expect(first.leveledUp).toBe(true);
    const second = addMokoBond('courageping', 30);
    expect(second.after.xp).toBe(130);
    expect(second.leveledUp).toBe(false);
    expect(getMokoBond('courageping')).toEqual({ xp: 130, plays: 2 });
    expect(getMokoBond('heartping').xp).toBe(0);
    const raw = localStorage.getItem(mokoBondKey('courageping')) || '';
    expect(JSON.parse(raw).xp).toBe(130);
  });

  it('首局的小额默契不升级', () => {
    const r = addMokoBond('heartping', 10);
    expect(r.leveledUp).toBe(false);
    expect(r.after.level).toBe(1);
  });

  it('损坏数据回落为 0，不抛错', () => {
    localStorage.setItem(mokoBondKey('courageping'), '{bad json');
    expect(getMokoBond('courageping')).toEqual({ xp: 0, plays: 0 });
    localStorage.setItem(mokoBondKey('courageping'), JSON.stringify({ xp: 'abc', plays: -2 }));
    expect(getMokoBond('courageping')).toEqual({ xp: 0, plays: 0 });
  });
});

describe('mokoCheer 萌可反应台词', () => {
  it('idle 返回空串（由调用方回落到萌可自我介绍）', () => {
    expect(mokoCheer('idle', '正正萌可', 3)).toBe('');
  });

  it('同一 seed 稳定、能替换名字、不残留占位符', () => {
    const a = mokoCheer('correct', '正正萌可', 1);
    expect(a).toBe(mokoCheer('correct', '正正萌可', 1));
    expect(a).toContain('正正萌可');
    expect(a).not.toMatch(/\{name\}/);
    const lines = [0, 1, 2, 3, 4, 5].map((s) => mokoCheer('wrong', '正正萌可', s));
    expect(lines.some((l) => l !== lines[0])).toBe(true);
    expect(lines.every((l) => !l.includes('{name}'))).toBe(true);
  });

  it('连击台词带上连击数', () => {
    expect(mokoCheer('combo', '正正萌可', 0, 5)).toContain('5');
    expect(mokoCheer('bless', '正正萌可', 0)).toContain('正正萌可');
  });
});
