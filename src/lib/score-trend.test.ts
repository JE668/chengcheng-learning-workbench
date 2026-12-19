import { describe, it, expect } from 'vitest';
import { buildScoreTrend } from '@/lib/score-trend';

describe('buildScoreTrend', () => {
  it('第一次玩：说第一次挑战，平均与最高就是本次分数', () => {
    const t = buildScoreTrend([], 120);
    expect(t.prev).toBeNull();
    expect(t.delta).toBeNull();
    expect(t.direction).toBe('first');
    expect(t.best).toBe(120);
    expect(t.avg).toBe(120);
    expect(t.played).toBe(0);
    expect(t.summary).toContain('第一次挑战');
  });

  it('比上次高：delta 为正，方向 up', () => {
    const t = buildScoreTrend([10, 20, 30, 120], 120);
    expect(t.prev).toBe(30);
    expect(t.delta).toBe(90);
    expect(t.direction).toBe('up');
    expect(t.played).toBe(3);
    expect(t.best).toBe(120);
    expect(t.avg).toBe(45);
    expect(t.summary).toBe('比上次 +90 · 近 4 次平均 45 分 · 最高 120 分');
  });

  it('比上次低：delta 带负号，方向 down', () => {
    const t = buildScoreTrend([80, 60], 50);
    expect(t.delta).toBe(-10);
    expect(t.direction).toBe('down');
    expect(t.summary).toContain('比上次 -10');
  });

  it('和上次一样：方向 same', () => {
    const t = buildScoreTrend([70, 70], 70);
    expect(t.delta).toBe(0);
    expect(t.direction).toBe('same');
    expect(t.summary).toContain('和上次一样');
  });

  it('末尾不是本次分数时自动补上（台账比本机少一次）', () => {
    const t = buildScoreTrend([10, 20], 99);
    expect(t.prev).toBe(20);
    expect(t.delta).toBe(79);
    expect(t.best).toBe(99);
  });

  it('脏数据（NaN/负数/小数）先归一，再算口径', () => {
    const t = buildScoreTrend([Number.NaN, -5, 12.7], 20);
    expect(t.prev).toBe(12);
    expect(t.best).toBe(20);
    expect(t.avg).toBe(11);
  });

  it('本次 0 分也要能算（不能再被空表短路掉）', () => {
    const t = buildScoreTrend([], 0);
    expect(t.direction).toBe('first');
    expect(t.best).toBe(0);
    expect(t.avg).toBe(0);
  });
});
