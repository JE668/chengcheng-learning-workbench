import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PracticeSubmitResult } from '@/lib/daily-practice';
import { QuestFinish } from './QuestFinish';
import type { MachineReview } from './machines/machine-meta';

const result = {
  ok: true,
  correct: 9,
  total: 9,
  completed: true,
  subjects: [{ subject: 'math', correct: 9, total: 9, status: 'passed' }],
} as unknown as PracticeSubmitResult;

const base = {
  result,
  stages: [],
  stars: [3],
  score: 128,
  summary: '今天算术很稳。',
  recent: [96, 118, 128],
  onRetry: () => {},
  onHome: () => {},
};

const machines: MachineReview[] = [
  { kind: 'dial', label: '7 + 5 = ?', tries: 1, firstOk: true, ms: 2000 },
  { kind: 'dial', label: '9 - 4 = ?', tries: 3, firstOk: false, ms: 6000 },
  { kind: 'tone', label: 'mā 是哪一声', tries: 2, firstOk: false, ms: 5000 },
];

describe('整局结算的机关熟练度', () => {
  it('按机关汇总一次答对数与平均尝试次数', () => {
    render(<QuestFinish {...base} machines={machines} onRetry={vi.fn()} onHome={vi.fn()} />);

    expect(screen.getByTestId('finish-machines')).toBeTruthy();
    const dial = screen.getByTestId('machine-stat-dial');
    expect(dial.getAttribute('data-total')).toBe('2');
    expect(dial.getAttribute('data-first-ok')).toBe('1');
    expect(dial.textContent).toContain('一次答对 1/2');
    expect(dial.textContent).toContain('平均 2.0 次');

    const tone = screen.getByTestId('machine-stat-tone');
    expect(tone.textContent).toContain('一次答对 0/1');
    expect(screen.queryByTestId('machine-stat-spell')).toBeNull();
  });

  it('没有机关记录时不渲染这张卡，老调用点不受影响', () => {
    render(<QuestFinish {...base} onRetry={vi.fn()} onHome={vi.fn()} />);
    expect(screen.queryByTestId('finish-machines')).toBeNull();
  });
});
