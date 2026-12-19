import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StageClear } from './StageClear';
import type { MachineReview } from './machines/machine-meta';

const base = {
  stageName: '拼音城堡',
  stageIcon: '🏰',
  stars: 2,
  perfect: false,
  stageScore: 36,
  isLast: false,
  onNext: () => {},
};

const review: MachineReview[] = [
  { kind: 'dial', label: '7 + 5 = ?', tries: 2, firstOk: false, ms: 4200 },
  { kind: 'spell', label: 'cat', tries: 1, firstOk: true, ms: 1800 },
];

describe('关卡结算的逐题复盘', () => {
  it('按题列出机关、尝试次数与首答耗时', () => {
    render(<StageClear {...base} review={review} onNext={vi.fn()} />);

    expect(screen.getByTestId('stage-review')).toBeTruthy();
    const first = screen.getByTestId('review-row-0');
    expect(first.getAttribute('data-kind')).toBe('dial');
    expect(first.getAttribute('data-tries')).toBe('2');
    expect(first.getAttribute('data-first-ok')).toBe('0');
    expect(first.textContent).toContain('拨号盘');
    expect(first.textContent).toContain('2 次');
    expect(first.textContent).toContain('4.2s');

    const second = screen.getByTestId('review-row-1');
    expect(second.getAttribute('data-first-ok')).toBe('1');
    expect(second.textContent).toContain('一次对');
    expect(second.textContent).toContain('cat');
  });

  it('没有复盘数据时不渲染这块，老调用点不会多出空壳', () => {
    render(<StageClear {...base} onNext={vi.fn()} />);
    expect(screen.queryByTestId('stage-review')).toBeNull();
  });
});
