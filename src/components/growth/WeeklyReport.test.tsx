import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import WeeklyReport from './WeeklyReport';
import { recordRunLog } from '@/lib/game-weekly';

const DAY = 24 * 3600 * 1000;
const titleOf = (id: string) => (id === 'game-a' ? '十格阵' : id === 'game-b' ? '声调烤炉' : id);
const subjectOf = (id: string) => (id === 'game-a' ? '数学' : id === 'game-b' ? '语文' : undefined);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('成长册 × 这周正确率周报', () => {
  it('没记录时给一句空状态', () => {
    render(<WeeklyReport titleOf={titleOf} subjectOf={subjectOf} />);
    expect(screen.getByTestId('weekly-report').getAttribute('data-runs')).toBe('0');
    expect(screen.getByTestId('weekly-report-empty').textContent).toContain('这周还没攒下闯关记录');
  });

  it('有记录时写出局数、正确率、学科条、进步最大与最该回头看的', () => {
    const now = Date.now();
    recordRunLog('game-a', 6, 8, 80, now - 1 * DAY);
    recordRunLog('game-a', 7, 8, 90, now - 2 * DAY);
    recordRunLog('game-b', 3, 5, 70, now - 2 * DAY);
    recordRunLog('game-a', 4, 10, 40, now - 8 * DAY);
    recordRunLog('game-b', 3, 5, 60, now - 10 * DAY);
    render(<WeeklyReport titleOf={titleOf} subjectOf={subjectOf} />);
    const box = screen.getByTestId('weekly-report');
    expect(box.getAttribute('data-runs')).toBe('3');
    expect(screen.getByTestId('weekly-report-runs').textContent).toContain('3');
    expect(screen.getByTestId('weekly-report-correct').textContent).toContain('16/21');
    expect(screen.getByTestId('weekly-report-acc').textContent).toContain('76%');
    expect(screen.getByTestId('weekly-report-delta').textContent).toContain('比前 7 天高 29%');
    expect(screen.getByTestId('weekly-report-delta').getAttribute('data-delta')).toBe('29');
    expect(screen.getByTestId('weekly-report-subject-0').getAttribute('data-subject')).toBe('语文');
    expect(screen.getByTestId('weekly-report-subject-1').getAttribute('data-acc')).toBe('81');
    expect(screen.getByTestId('weekly-report-best').textContent).toContain('十格阵');
    expect(screen.getByTestId('weekly-report-best').textContent).toContain('+41%');
    expect(screen.getByTestId('weekly-report-weak').textContent).toContain('声调烤炉');
    expect(screen.getByTestId('weekly-report-weak').textContent).toContain('60%');
  });
});
