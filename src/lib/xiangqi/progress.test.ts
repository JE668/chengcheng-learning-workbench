import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  addDone,
  clearProgress,
  doneCount,
  emptyProgress,
  getProgressServerSnapshot,
  getProgressSnapshot,
  loadProgress,
  markLessonDone,
  markPuzzleSolved,
  resetProgress,
  subscribeProgress,
} from './progress';

describe('xiangqi progress', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgress();
  });

  it('addDone 不重复、保持原有顺序', () => {
    expect(addDone([], 'a')).toEqual(['a']);
    expect(addDone(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(addDone(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
  });

  it('看完一课、解出一题都会落盘，并能读回来', () => {
    markLessonDone('board-map');
    markPuzzleSolved('che-bing');
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(loadProgress()).toEqual({ lessons: ['board-map'], puzzles: ['che-bing'] });
    expect(doneCount(getProgressSnapshot())).toBe(2);
  });

  it('同一课看两遍只记一次', () => {
    markLessonDone('board-map');
    markLessonDone('board-map');
    expect(getProgressSnapshot().lessons).toEqual(['board-map']);
  });

  it('订阅者会收到变更通知', () => {
    const spy = vi.fn();
    const off = subscribeProgress(spy);
    markLessonDone('rook');
    expect(spy).toHaveBeenCalled();
    off();
  });

  it('坏数据不炸：JSON 损坏时退化成空进度', () => {
    window.localStorage.setItem(STORAGE_KEY, '{oops');
    expect(loadProgress()).toEqual(emptyProgress());
  });

  it('数组里混进非字符串会被过滤掉', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ lessons: ['rook', 3, null], puzzles: 'x' })
    );
    expect(loadProgress()).toEqual({ lessons: ['rook'], puzzles: [] });
  });

  it('resetProgress 清空存储与快照', () => {
    markLessonDone('rook');
    resetProgress();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(getProgressSnapshot()).toEqual(emptyProgress());
    clearProgress();
  });

  it('服务端快照恒为空且引用稳定', () => {
    markLessonDone('rook');
    expect(getProgressServerSnapshot()).toEqual(emptyProgress());
    expect(getProgressServerSnapshot()).toBe(getProgressServerSnapshot());
  });
});
