import { describe, expect, it } from 'vitest';
import {
  MAX_STORY_ACTIONS,
  STORY_BASE_SCORE,
  STORY_LEVELS,
  STORY_PERFECT_BONUS,
  STORY_STEPS,
  STORY_STREAK_BONUS,
  STORY_WIN_LOOK_BONUS,
  buildStoryRun,
  normalizeStoryLevel,
  storyConfig,
} from './story-fork';

describe('story-fork 规则层', () => {
  it('同一种子出同一份题面，换种子只换选项顺序', () => {
    const a = buildStoryRun(4242, 3);
    const b = buildStoryRun(4242, 3);
    const c = buildStoryRun(4243, 3);
    expect(a).toEqual(b);
    expect(a.map((r) => r.scene)).toEqual(c.map((r) => r.scene));
    expect(a.map((r) => r.choices.map((x) => x.text).join('|'))).not.toEqual(
      c.map((r) => r.choices.map((x) => x.text).join('|'))
    );
  });

  it('三档的回看次数与每处说法数对得上', () => {
    expect(STORY_LEVELS.map((l) => l.looks)).toEqual([3, 3, 2]);
    expect(STORY_LEVELS.map((l) => l.options)).toEqual([2, 3, 3]);
    for (const lv of [1, 2, 3] as const) {
      const cfg = storyConfig(lv);
      const rounds = buildStoryRun(7, lv);
      expect(rounds.length).toBe(STORY_STEPS.length);
      for (const r of rounds) expect(r.choices.length).toBe(cfg.options);
    }
  });

  it('每一处只有一个说得通的选项，说法不重复', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const r of buildStoryRun(99, lv)) {
        expect(r.choices[r.answer].ok).toBe(true);
        expect(r.choices.filter((c) => c.ok).length).toBe(1);
        expect(new Set(r.choices.map((c) => c.text)).size).toBe(r.choices.length);
      }
    }
  });

  it('学徒档只给两个说法，掌柜档三个说法都在，且都来自原故事', () => {
    const lv1 = buildStoryRun(2026, 1);
    const lv3 = buildStoryRun(2026, 3);
    lv1.forEach((r, i) => {
      const all = STORY_STEPS[i].options.map((o) => o.text);
      for (const c of r.choices) expect(all).toContain(c.text);
      expect(r.choices.length).toBe(2);
    });
    lv3.forEach((r, i) => {
      const all = STORY_STEPS[i].options.map((o) => o.text).sort();
      expect(r.choices.map((c) => c.text).sort()).toEqual(all);
    });
  });

  it('每处都有场景、问题与步号台词，局内不重复', () => {
    const rounds = buildStoryRun(2026, 2);
    const ids = rounds.map((r) => r.id);
    expect(ids).toEqual(STORY_STEPS.map((s) => s.id));
    expect(new Set(rounds.map((r) => r.scene)).size).toBe(rounds.length);
    for (const r of rounds) {
      expect(r.scene.length).toBeGreaterThan(8);
      expect(r.question.length).toBeGreaterThan(4);
      expect(r.orderLine).toContain('第 ' + r.id + ' 处');
      expect(r.orderLine).toContain(r.question);
    }
  });

  it('故事干净：每处三选项且只有一个对，档位与常量都对', () => {
    expect(STORY_STEPS.length).toBe(10);
    expect(new Set(STORY_STEPS.map((s) => s.id)).size).toBe(STORY_STEPS.length);
    for (const s of STORY_STEPS) {
      expect(s.options.length).toBe(3);
      expect(s.options.filter((o) => o.ok).length).toBe(1);
      for (const o of s.options) {
        expect(o.text.length).toBeGreaterThan(4);
        expect(o.why.length).toBeGreaterThan(4);
      }
    }
    expect(normalizeStoryLevel(0)).toBe(1);
    expect(normalizeStoryLevel(9)).toBe(3);
    expect(normalizeStoryLevel(undefined)).toBe(1);
    expect(normalizeStoryLevel(2.7)).toBe(2);
    expect(STORY_BASE_SCORE).toBe(12);
    expect(STORY_STREAK_BONUS).toBe(2);
    expect(STORY_PERFECT_BONUS).toBe(8);
    expect(STORY_WIN_LOOK_BONUS).toBe(10);
    expect(MAX_STORY_ACTIONS).toBeGreaterThanOrEqual(40);
  });
});
