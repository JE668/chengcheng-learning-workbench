import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import StoryPracticeClient from './StoryPracticeClient';
import { mokoCollection } from '@/lib/moko-collection';
import { buildTagPractice } from '@/lib/story-quiz';
import { FOCUS_STAT_KEY, type FocusRun } from '@/lib/game-focus-log';
import { TAG_MISS_KEY } from '@/lib/game-tags-log';

vi.mock('@/lib/sfx', () => ({ sfxCorrect: vi.fn(), sfxWrong: vi.fn() }));

const chars = mokoCollection.map((m) => ({ key: m.key, name: m.name, category: m.category }));
const TAG = '表内乘法';
const SEED = 20261220;
const qs = buildTagPractice(chars, TAG, SEED, 6);

function open(tag = TAG) {
  window.history.replaceState({}, '', '/story/practice?tag=' + encodeURIComponent(tag));
  return render(<StoryPracticeClient chars={chars} />);
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});

afterEach(cleanup);

describe('故事题 · 只练这一类', () => {
  it('按 URL 的题型出第一题：进度、题干、四个选项都在', () => {
    open();
    const bar = screen.getByTestId('practice-progress');
    expect(bar.getAttribute('data-idx')).toBe('0');
    expect(bar.getAttribute('data-total')).toBe('6');
    expect(screen.getByTestId('practice-tag').textContent).toContain(TAG);
    expect(screen.getByTestId('practice-question').textContent).toBe(qs[0].q);
    expect(screen.getByTestId('practice-opt-0').textContent).toContain(qs[0].options[0]);
    expect(screen.queryByTestId('practice-feedback')).toBeNull();
  });

  it('答对给对勾、下一题推进一题', () => {
    open();
    fireEvent.click(screen.getByTestId('practice-opt-' + qs[0].answer));
    const fb = screen.getByTestId('practice-feedback');
    expect(fb.getAttribute('data-ok')).toBe('true');
    expect(fb.textContent).toContain('答对');
    fireEvent.click(screen.getByTestId('practice-next'));
    expect(screen.getByTestId('practice-progress').getAttribute('data-idx')).toBe('1');
    expect(screen.getByTestId('practice-question').textContent).toBe(qs[1].q);
  });

  it('答错说明正确答案，并按题型记进成长册的错题流水', () => {
    open();
    const wrong = (qs[0].answer + 1) % 4;
    fireEvent.click(screen.getByTestId('practice-opt-' + wrong));
    const fb = screen.getByTestId('practice-feedback');
    expect(fb.getAttribute('data-ok')).toBe('false');
    expect(fb.textContent).toContain('正确答案是「' + qs[0].options[qs[0].answer] + '」');
    const raw = JSON.parse(localStorage.getItem(TAG_MISS_KEY) || '[]');
    expect(
      raw.some(
        (row: { gameId: string; tag: string; wrong: number }) =>
          row.gameId === 'story-capture' && row.tag === TAG && row.wrong === 1
      )
    ).toBe(true);
  });

  it('六题答完给成绩，并记一条练习局成绩（画折线用）', () => {
    open();
    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(screen.getByTestId('practice-opt-' + qs[i].answer));
      fireEvent.click(screen.getByTestId('practice-next'));
    }
    const done = screen.getByTestId('practice-done');
    expect(done.getAttribute('data-correct')).toBe('6');
    expect(done.getAttribute('data-total')).toBe('6');
    expect(done.textContent).toContain('练完啦');
    const runs = JSON.parse(localStorage.getItem(FOCUS_STAT_KEY) || '[]') as FocusRun[];
    expect(runs).toHaveLength(1);
    expect(runs[0].gameId).toBe('story-capture');
    expect(runs[0].tag).toBe(TAG);
    expect(runs[0].correct).toBe(6);
    expect(screen.getByTestId('focus-trend').getAttribute('data-count')).toBe('1');
  });

  it('再练一组回到第一题，折线留着', () => {
    open();
    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(screen.getByTestId('practice-opt-' + qs[i].answer));
      fireEvent.click(screen.getByTestId('practice-next'));
    }
    fireEvent.click(screen.getByTestId('practice-again'));
    expect(screen.getByTestId('practice-progress').getAttribute('data-idx')).toBe('0');
    expect(screen.getByTestId('focus-trend').getAttribute('data-count')).toBe('1');
  });

  it('没带题型给提示；这类题攒不出来时指回故事页', () => {
    open('');
    expect(screen.getByTestId('practice-notag').textContent).toContain('回成长册');
    cleanup();
    localStorage.clear();
    open('故事理解');
    expect(screen.getByTestId('practice-empty').textContent).toContain('去故事页');
  });
});
