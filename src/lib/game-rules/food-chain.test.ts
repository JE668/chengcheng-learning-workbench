import { describe, expect, it } from 'vitest';
import {
  CHAIN_LEVELS,
  FOOD_CHAINS,
  buildChainRun,
  chainStep,
  normalizeChainLevel,
} from '@/lib/game-rules/food-chain';

describe('草原食物链规则层', () => {
  it('同一个种子生成同一局', () => {
    for (const lv of [1, 2, 3] as const) {
      expect(buildChainRun(2026, lv)).toEqual(buildChainRun(2026, lv));
    }
  });

  it('三档的链数与链长都对得上', () => {
    const lv1 = buildChainRun(11, 1);
    const lv2 = buildChainRun(11, 2);
    const lv3 = buildChainRun(11, 3);
    expect(lv1).toHaveLength(CHAIN_LEVELS[0].goal);
    expect(lv2).toHaveLength(CHAIN_LEVELS[1].goal);
    expect(lv3).toHaveLength(CHAIN_LEVELS[2].goal);
    expect(lv1.every((r) => r.chain.steps.length === 3)).toBe(true);
    expect(lv2.every((r) => r.chain.steps.length === 4)).toBe(true);
    expect(lv3.every((r) => r.chain.steps.length === 5)).toBe(true);
  });

  it('卡片架 = 后面的生物 + 干扰卡，且干扰一定不是本条链的一环', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const round of buildChainRun(77, lv)) {
        const own = new Set(round.chain.steps.map((s) => s.id));
        const middle = round.chain.steps.slice(1).map((s) => s.id);
        const cfg = CHAIN_LEVELS[lv - 1];
        expect(round.rack).toHaveLength(middle.length + cfg.decoys);
        expect(new Set(round.rack).size).toBe(round.rack.length);
        // 该有的都在
        for (const id of middle) expect(round.rack).toContain(id);
        // 干扰卡不是本条链的一环
        for (const id of round.rack) if (!middle.includes(id)) expect(own.has(id)).toBe(false);
      }
    }
  });

  it('提示只给起点与终点，不写中间环节', () => {
    const round = buildChainRun(5, 2)[0];
    const first = round.chain.steps[0].name;
    const last = round.chain.steps[round.chain.steps.length - 1].name;
    expect(round.prompt).toContain('「' + first + '」');
    expect(round.prompt).toContain('「' + last + '」');
    for (const step of round.chain.steps.slice(1, -1)) {
      expect(round.prompt.includes(step.name)).toBe(false);
    }
  });

  it('档位越界钳到 1..3', () => {
    expect(normalizeChainLevel(0)).toBe(1);
    expect(normalizeChainLevel(99)).toBe(3);
    expect(normalizeChainLevel(Number.NaN)).toBe(1);
    expect(normalizeChainLevel(2.7)).toBe(2);
  });

  it('链条表自洽：id 唯一、每档链数够用、每一环都有名字与 emoji', () => {
    const ids = FOOD_CHAINS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lv of [1, 2, 3] as const) {
      const available = FOOD_CHAINS.filter((c) => c.level <= lv).length;
      expect(available).toBeGreaterThanOrEqual(CHAIN_LEVELS[lv - 1].goal);
    }
    for (const c of FOOD_CHAINS) {
      expect(c.zh.length).toBeGreaterThan(4);
      for (const s of c.steps) {
        expect(s.name.length).toBeGreaterThan(0);
        expect(s.emoji.length).toBeGreaterThan(0);
        expect(chainStep(s.id).name).toBe(s.name);
      }
    }
  });
});
