import { describe, it, expect } from 'vitest';
import {
  SHADOW_LEVELS,
  buildShadowRun,
  clockText,
  normalizeShadowLevel,
  shadowOf,
  sunSideOf,
} from '@/lib/game-rules/shadow-clock';

describe('shadow-clock 造题', () => {
  it('同一个种子给出同一局，换种子会变', () => {
    const a = buildShadowRun(2026, 1);
    const b = buildShadowRun(2026, 1);
    expect(a).toEqual(b);
    const other = buildShadowRun(2027, 1);
    expect(other[0].cards).not.toEqual(a[0].cards);
  });

  it('三档的时刻数、蜡烛数与影子卡数', () => {
    [1, 2, 3].forEach((lv) => {
      const cfg = SHADOW_LEVELS[lv - 1];
      const rounds = buildShadowRun(77 + lv, lv);
      expect(rounds.length).toBe(cfg.goal);
      rounds.forEach((r) => expect(r.cards.length).toBe(cfg.cards));
      const hours = rounds.map((r) => r.hour);
      expect(new Set(hours).size).toBe(hours.length);
    });
  });

  it('每轮正好有一张影子是对的，其余都对不上', () => {
    const rounds = buildShadowRun(4321, 3);
    rounds.forEach((round) => {
      const answer = shadowOf(round.hour);
      const hit = round.cards.filter((c) => c.dir === answer.dir && c.len === answer.len);
      expect(hit.length).toBe(1);
      const keys = round.cards.map((c) => c.dir + c.len);
      expect(new Set(keys).size).toBe(keys.length);
    });
  });

  it('影子方向与长度按太阳位置算：上午朝左、下午朝右、正午在杆子底下', () => {
    expect(sunSideOf(6)).toBe('east');
    expect(sunSideOf(12)).toBe('noon');
    expect(sunSideOf(18)).toBe('west');
    expect(shadowOf(6)).toEqual({ dir: 'left', len: 3 });
    expect(shadowOf(9)).toEqual({ dir: 'left', len: 3 });
    expect(shadowOf(10)).toEqual({ dir: 'left', len: 2 });
    expect(shadowOf(12)).toEqual({ dir: 'center', len: 1 });
    expect(shadowOf(14)).toEqual({ dir: 'right', len: 2 });
    expect(shadowOf(18)).toEqual({ dir: 'right', len: 3 });
  });

  it('提示卡只报时刻和太阳方向，不直接给答案', () => {
    buildShadowRun(99, 2).forEach((round) => {
      expect(round.prompt).toContain(clockText(round.hour));
      expect(round.prompt).toContain('太阳');
      expect(round.prompt).not.toContain('朝左');
      expect(round.prompt).not.toContain('朝右');
    });
  });

  it('档位钳制在 1~3，缺省按学徒', () => {
    expect(normalizeShadowLevel(0)).toBe(1);
    expect(normalizeShadowLevel(1.9)).toBe(1);
    expect(normalizeShadowLevel(2)).toBe(2);
    expect(normalizeShadowLevel(9)).toBe(3);
    expect(normalizeShadowLevel(undefined)).toBe(1);
    expect(buildShadowRun(5, undefined).length).toBe(SHADOW_LEVELS[0].goal);
  });
});
