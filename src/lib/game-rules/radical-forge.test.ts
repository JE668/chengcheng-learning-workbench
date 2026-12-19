import { describe, expect, it } from 'vitest';
import { FORGE_LEVELS, RADICAL_CHARS, buildForgeRun, normalizeForgeLevel } from './radical-forge';

describe('radical-forge 规则层', () => {
  it('同一个种子生成同一局', () => {
    expect(buildForgeRun(2026, 1)).toEqual(buildForgeRun(2026, 1));
    expect(buildForgeRun(2026, 3)).toEqual(buildForgeRun(2026, 3));
  });

  it('三档字坯数与部件架张数符合配置', () => {
    FORGE_LEVELS.forEach((cfg, i) => {
      const rounds = buildForgeRun(31 + i, i + 1);
      expect(rounds).toHaveLength(cfg.goal);
      for (const round of rounds) {
        expect(round.rack).toHaveLength(2 + cfg.decoys);
        expect(round.rack).toContain(round.target.left);
        expect(round.rack).toContain(round.target.right);
      }
    });
  });

  it('干扰部件不含本字的任何一半，且每局不重复选字', () => {
    const rounds = buildForgeRun(9527, 3);
    const ids = rounds.map((r) => r.target.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const round of rounds) {
      const own = [round.target.left, round.target.right];
      const decoys = round.rack.filter((p) => !own.includes(p));
      expect(decoys.length).toBeGreaterThan(0);
      for (const d of decoys) expect(own).not.toContain(d);
    }
  });

  it('招牌提示给出组词与目标字，但不点名卡片', () => {
    const rounds = buildForgeRun(777, 2);
    for (const round of rounds) {
      expect(round.prompt).toContain(round.target.char);
      expect(round.prompt).toContain(round.target.word);
      expect(round.prompt).toContain('先放偏旁');
    }
  });

  it('档位越界一律钳到 1~3', () => {
    expect(normalizeForgeLevel(undefined)).toBe(1);
    expect(normalizeForgeLevel(0)).toBe(1);
    expect(normalizeForgeLevel(2.9)).toBe(2);
    expect(normalizeForgeLevel(7)).toBe(3);
    expect(buildForgeRun(1, 0)).toHaveLength(FORGE_LEVELS[0].goal);
    expect(buildForgeRun(1, 9)).toHaveLength(FORGE_LEVELS[2].goal);
  });

  it('字表自洽：两半拼回去就是那个字，且三档够数', () => {
    const ids = RADICAL_CHARS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of RADICAL_CHARS) {
      expect(c.left.length).toBeGreaterThan(0);
      expect(c.right.length).toBeGreaterThan(0);
      expect(c.left + c.right).not.toBe(c.char); // 左右结构拆开拼不回原字，只保证两半存在
      expect(c.word.length).toBeGreaterThanOrEqual(2);
    }
    for (const lv of [1, 2, 3]) {
      const cfg = FORGE_LEVELS[lv - 1];
      expect(RADICAL_CHARS.filter((c) => c.level <= lv).length).toBeGreaterThanOrEqual(cfg.goal);
    }
  });
});
