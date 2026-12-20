import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

import { useGaRun } from './ga-hook';
import { clearTagMisses, weeklyTopTags } from './game-tags-log';
import { readRunLog } from './game-weekly';

beforeEach(() => {
  localStorage.clear();
  clearTagMisses();
});

describe('useGaRun × 本周错题流水', () => {
  it('答错时只是打上标签，结算那一刻才落账', () => {
    const { result } = renderHook(() => useGaRun({ gameId: 'tone-detective', onFinish: () => {} }));
    act(() => {
      result.current.answer(false, '第 3 声');
      result.current.answer(true, '第 1 声');
      result.current.answer(false, '第 3 声');
    });
    expect(weeklyTopTags()).toEqual([]);
    act(() => {
      result.current.finish();
    });
    const rows = weeklyTopTags();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ gameId: 'tone-detective', tag: '第 3 声', wrong: 2 });
  });
});

describe('useGaRun × 闯关流水', () => {
  it('结算时把这一局的答对/总题数记进周报流水，重开再结只记一次', () => {
    const { result } = renderHook(() => useGaRun({ gameId: 'tone-detective', onFinish: () => {} }));
    act(() => {
      result.current.answer(true, '第 1 声');
      result.current.answer(true, '第 1 声');
      result.current.answer(false, '第 3 声');
    });
    expect(readRunLog()).toEqual([]);
    act(() => {
      result.current.finish();
      result.current.finish();
    });
    const rows = readRunLog();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ gameId: 'tone-detective', correct: 2, total: 3 });
    expect(rows[0].score).toBe(result.current.score);
  });
});
