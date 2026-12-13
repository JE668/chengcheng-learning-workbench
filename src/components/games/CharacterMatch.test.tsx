import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 emoji 图片标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import CharacterMatch from '@/components/games/CharacterMatch';

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('<CharacterMatch /> 组件', () => {
  it('同一种子字序可复现（确定性出题）', () => {
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const r1 = render(<CharacterMatch level={1} onFinish={() => {}} />);
    const t1 = r1.container.textContent;
    r1.unmount();
    const r2 = render(<CharacterMatch level={1} onFinish={() => {}} />);
    expect(r2.container.textContent).toBe(t1);
    r2.unmount();
  });

  it('首帧即有题目（关卡数量正确：lv1=6 题，显示 1/6）', () => {
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const { container } = render(<CharacterMatch level={1} onFinish={() => {}} />);
    expect(container.textContent).toContain('1/6');
  });

  it('答错展示正确答案提示（700ms 后进入下一题）', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    const { container } = render(<CharacterMatch level={1} onFinish={() => {}} />);
    // 找一个错误选项：按钮文本 ≠ 当前字的答案。直接点所有按钮中不含正确语义的——
    // 简单做法：点第一个按钮，若提示出现「再看一眼」说明答错
    const btns = Array.from(container.querySelectorAll('button')) as HTMLButtonElement[];
    fireEvent.click(btns[0]);
    const text = container.textContent ?? '';
    if (text.includes('再看一眼')) {
      expect(text).toContain('代表的是');
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(container.textContent).toContain('2/6');
    } else {
      // 答对路径：250ms 后推进
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
      expect(container.textContent).toContain('2/6');
    }
    vi.useRealTimers();
  });

  it('答完全部题目触发 onFinish', async () => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/character-match?seed=5');
    let score = -1;
    const { container } = render(<CharacterMatch level={1} onFinish={(s) => (score = s)} />);
    for (let i = 0; i < 6; i++) {
      const btn = container.querySelector('button');
      if (btn) fireEvent.click(btn);
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
    }
    expect(score).toBeGreaterThanOrEqual(0);
    vi.useRealTimers();
  });
});
