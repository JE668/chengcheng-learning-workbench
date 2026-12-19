import { describe, expect, it } from 'vitest';
import type { PracticeQuestion } from '@/lib/daily-practice';
import {
  MACHINE_ICON,
  MACHINE_NAME,
  machineStats,
  reviewLabel,
  type MachineReview,
} from './machine-meta';

function row(kind: MachineReview['kind'], firstOk: boolean, tries = 1): MachineReview {
  return { kind, label: 'x', tries, firstOk, ms: 1000 };
}

describe('机关复盘的元数据', () => {
  it('五种机关都有图标和名字，界面上不会出现空图标', () => {
    const kinds = ['dial', 'scale', 'tone', 'spell', 'grab'] as const;
    for (const kind of kinds) {
      expect(MACHINE_ICON[kind]).toBeTruthy();
      expect(MACHINE_NAME[kind]).toBeTruthy();
    }
  });

  it('按固定顺序归并，没出现的机关不占位置', () => {
    const stats = machineStats([row('spell', true), row('dial', false, 3), row('dial', true)]);
    expect(stats.map((s) => s.kind)).toEqual(['dial', 'spell']);
    expect(stats[0]).toMatchObject({ total: 2, firstOk: 1 });
    expect(stats[0].avgTries).toBe(2);
    expect(stats[1]).toMatchObject({ total: 1, firstOk: 1, avgTries: 1 });
  });

  it('一次都没点时按 1 次算，避免平均次数出现 0', () => {
    const stats = machineStats([row('grab', false, 0)]);
    expect(stats[0].avgTries).toBe(1);
  });
});

describe('复盘标签', () => {
  it('短题干原样保留', () => {
    const q = {
      id: 'm',
      kind: 'math',
      subject: '数学',
      prompt: '4 + 3 = ?',
      options: ['3', '7'],
      answer: 1,
      explain: '',
    } as PracticeQuestion;
    expect(reviewLabel(q)).toBe('4 + 3 = ?');
  });

  it('长题干压到一行并加省略号', () => {
    const q = {
      id: 'm2',
      kind: 'math',
      subject: '数学',
      prompt: '小明有 12 颗糖，分给 3 个小朋友，每人分到几颗糖？',
      options: ['3', '4'],
      answer: 1,
      explain: '',
    } as PracticeQuestion;
    const label = reviewLabel(q);
    expect(label.length).toBeLessThanOrEqual(14);
    expect(label.endsWith('…')).toBe(true);
  });
});
