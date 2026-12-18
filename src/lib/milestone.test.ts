// @vitest-environment node
/**
 * 非闯关模块里程碑上报的钳制规则（src/lib/milestone.ts）单测。
 *
 * 规则目标：客户端只能「请求」星级，服务端钳到「历史最佳 + 1」，一次请求刷满星失效。
 */
import { describe, expect, it } from 'vitest';
import {
  MILESTONE_MAX_GAIN_PER_REPORT,
  MILESTONE_MAX_STARS,
  MILESTONE_MAX_TOTAL,
  clampMilestoneStars,
  isMilestoneClamped,
  isValidMilestoneEvidence,
  normalizeMilestoneStars,
} from './milestone';

describe('normalizeMilestoneStars', () => {
  it('截断到 0~3 并四舍五入', () => {
    expect(normalizeMilestoneStars(3)).toBe(3);
    expect(normalizeMilestoneStars(9)).toBe(MILESTONE_MAX_STARS);
    expect(normalizeMilestoneStars(-4)).toBe(0);
    expect(normalizeMilestoneStars(2.4)).toBe(2);
    expect(normalizeMilestoneStars('2')).toBe(2);
  });

  it('不是数字时返回 null（调用方据此 400）', () => {
    expect(normalizeMilestoneStars('abc')).toBeNull();
    expect(normalizeMilestoneStars(undefined)).toBeNull();
    expect(normalizeMilestoneStars(null)).toBeNull();
    expect(normalizeMilestoneStars(NaN)).toBeNull();
  });
});

describe('isValidMilestoneEvidence', () => {
  it('不传证据也算合法（老调用点仍可用）', () => {
    expect(isValidMilestoneEvidence(undefined, undefined)).toBe(true);
  });

  it('correct/total 必须是整数且 0 ≤ correct ≤ total ≤ 200', () => {
    expect(isValidMilestoneEvidence(7, 8)).toBe(true);
    expect(isValidMilestoneEvidence(0, 8)).toBe(true);
    expect(isValidMilestoneEvidence(8, 8)).toBe(true);
    expect(isValidMilestoneEvidence(9, 8)).toBe(false);
    expect(isValidMilestoneEvidence(-1, 8)).toBe(false);
    expect(isValidMilestoneEvidence(1.5, 8)).toBe(false);
    expect(isValidMilestoneEvidence(1, 0)).toBe(false);
    expect(isValidMilestoneEvidence(1, MILESTONE_MAX_TOTAL + 1)).toBe(false);
    expect(isValidMilestoneEvidence('3', 8)).toBe(false);
  });
});

describe('clampMilestoneStars', () => {
  it('零最佳时最多给 1 星（不能一步登天）', () => {
    expect(clampMilestoneStars(3, 0)).toBe(MILESTONE_MAX_GAIN_PER_REPORT);
    expect(clampMilestoneStars(1, 0)).toBe(1);
    expect(clampMilestoneStars(0, 0)).toBe(0);
  });

  it('逐级爬坡：每次只允许 +1，满 3 星后不再变化', () => {
    expect(clampMilestoneStars(3, 1)).toBe(2);
    expect(clampMilestoneStars(3, 2)).toBe(3);
    expect(clampMilestoneStars(3, 3)).toBe(3);
    expect(clampMilestoneStars(1, 3)).toBe(1);
  });

  it('异常输入不会把星数顶到非法值', () => {
    expect(clampMilestoneStars(99, 0)).toBe(1);
    expect(clampMilestoneStars(-99, 3)).toBe(0);
    expect(clampMilestoneStars(2.6, 0)).toBe(1);
  });

  it('isMilestoneClamped 标记「这次被钳了」', () => {
    expect(isMilestoneClamped(3, clampMilestoneStars(3, 0))).toBe(true);
    expect(isMilestoneClamped(1, clampMilestoneStars(1, 0))).toBe(false);
  });
});
