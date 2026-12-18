// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildShopRun,
  HANZI_LEVELS,
  leftPart,
  normalizeHanziLevel,
  rightPart,
  WORDS,
} from '@/lib/game-rules/hanzi-signshop';

const SEED = 20261218;

describe('hanzi-signshop 出题规则', () => {
  it('同一 seed + level 两次生成完全一致（确定性）', () => {
    for (const lv of [1, 2, 3]) {
      const a = buildShopRun(SEED, lv);
      const b = buildShopRun(SEED, lv);
      expect(a).toEqual(b);
    }
  });

  it('不同 seed 给出不同的订单序列', () => {
    const a = buildShopRun(SEED, 2)
      .map((r) => r.word.id)
      .join(',');
    const b = buildShopRun(SEED + 1, 2)
      .map((r) => r.word.id)
      .join(',');
    expect(a).not.toBe(b);
  });

  it('三档订单数 = goal，且只出该档及以下难度的字', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = HANZI_LEVELS[lv - 1];
      const rounds = buildShopRun(SEED, lv);
      expect(rounds).toHaveLength(cfg.goal);
      for (const r of rounds) expect(r.word.level).toBeLessThanOrEqual(lv);
    }
  });

  it('相邻两单不重复同一个字', () => {
    for (const lv of [1, 2, 3]) {
      const rounds = buildShopRun(SEED, lv);
      for (let i = 1; i < rounds.length; i++) {
        expect(rounds[i].word.id).not.toBe(rounds[i - 1].word.id);
      }
    }
  });

  it('每单选项含正确答案、无重复，且不超过该档选项数', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = HANZI_LEVELS[lv - 1];
      for (const r of buildShopRun(SEED, lv)) {
        const leftIds = r.leftOptions.map((x) => x.id);
        const rightIds = r.rightOptions.map((x) => x.id);
        expect(leftIds).toContain(r.word.left);
        expect(rightIds).toContain(r.word.right);
        expect(new Set(leftIds).size).toBe(leftIds.length);
        expect(new Set(rightIds).size).toBe(rightIds.length);
        expect(leftIds.length).toBeLessThanOrEqual(cfg.leftChoices);
        expect(rightIds.length).toBeLessThanOrEqual(cfg.rightChoices);
      }
    }
  });

  it('题库里的字左右部件都在部件表里，且 level 合法', () => {
    for (const w of WORDS) {
      expect(leftPart(w.left)).toBeDefined();
      expect(rightPart(w.right)).toBeDefined();
      expect([1, 2, 3]).toContain(w.level);
      expect(w.char).toBeTruthy();
      expect(w.pinyin).toBeTruthy();
    }
  });

  it('normalizeHanziLevel 钳制到 1..3', () => {
    expect(normalizeHanziLevel(0)).toBe(1);
    expect(normalizeHanziLevel(1)).toBe(1);
    expect(normalizeHanziLevel(2.9)).toBe(2);
    expect(normalizeHanziLevel(99)).toBe(3);
    expect(normalizeHanziLevel(Number.NaN)).toBe(1);
  });
});
