/**
 * 算法练习页自动朗读的回归测试（对应「TTS 累赘、重复」反馈）。
 *
 * 旧行为：一个 effect 把「题目 + 当前步骤」绑在一起，依赖里有 stepIdx ——
 * 每答对一步就从头再念一遍题目，三步的题把题目念三遍；完成时再念一句
 * 「全部完成！最终答案是 X」，与「听萌可讲一遍」里的结论重复。
 * 现在：入口句（题目 + 第一步）→ 各步只念本步 → 完成句只报答案。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import type { AlgorithmQuestion } from '@/lib/algorithm/types';

const { playTts, cancelTts } = vi.hoisted(() => ({
  // 带参数签名：否则 mock 的 calls 是空元组，断言取 call[0] 会报 TS2493。
  playTts: vi.fn(async (_text: string, _lang?: string, _opts?: unknown) => {}),
  cancelTts: vi.fn(),
}));

vi.mock('@/lib/speak', () => ({ playTts, cancelTts }));
vi.mock('@/lib/sfx', () => ({ sfxComplete: vi.fn(), sfxWrong: vi.fn() }));

import { AlgorithmQuiz } from './AlgorithmQuiz';

const question: AlgorithmQuestion = {
  id: 'making-ten-9-5-1',
  topicId: 'making-ten',
  prompt: '9 + 5 = ?',
  digits: [9, 5],
  operator: '+',
  answer: 14,
  stepFields: [
    {
      id: 'step1',
      title: '第一步：把 5 拆开',
      description: '看到 9，要想到 1',
      display: '5 = 1 + ?',
      hint: '9 加 1 等于 10',
      inputs: [{ id: 'i1', expectedValue: 4 }],
    },
    {
      id: 'step2',
      title: '第二步：凑成 10',
      description: '把 9 和 1 相加',
      display: '9 + 1 = ?',
      hint: '9 + 1 = 10',
      inputs: [{ id: 'i2', expectedValue: 10 }],
    },
  ],
  explain: '9 加 5，把 5 拆成 1 和 4。9 + 1 = 10，10 + 4 = 14',
};

const spokenTexts = () => playTts.mock.calls.map((call) => String(call[0]));

async function answerStep(value: string) {
  const input = document.querySelector('input[type="number"]') as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { value } });
  });
  const submit = Array.from(document.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('提交答案')
  ) as HTMLButtonElement | undefined;
  expect(submit).toBeTruthy();
  await act(async () => {
    fireEvent.click(submit!);
  });
  await act(async () => {
    vi.advanceTimersByTime(400);
  });
}

function renderQuiz(props: Partial<Parameters<typeof AlgorithmQuiz>[0]> = {}) {
  return render(
    <AlgorithmQuiz
      question={question}
      onComplete={vi.fn()}
      onNext={vi.fn()}
      topicId="making-ten"
      level={1}
      {...props}
    />
  );
}

describe('AlgorithmQuiz 自动朗读', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    playTts.mockClear();
    cancelTts.mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('进入题目只念一次入口句（题目 + 第一步）', async () => {
    renderQuiz();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    const texts = spokenTexts();
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain('九 加 五 等于 几');
    expect(texts[0]).toContain('把 五 拆开');
  });

  it('答对第一步后只念这一步，不重念题目', async () => {
    renderQuiz();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    await answerStep('4');
    const texts = spokenTexts();
    expect(texts).toHaveLength(2);
    expect(texts[1]).not.toContain('九 加 五 等于 几');
    expect(texts[1]).toContain('凑成 十');
  });

  it('答完最后一题只念一句答案，且先停掉上一段', async () => {
    renderQuiz();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    await answerStep('4');
    await answerStep('10');
    const texts = spokenTexts();
    expect(texts).toHaveLength(3);
    expect(texts[2]).toContain('全部完成');
    expect(texts[2]).toContain('十四');
    expect(texts[2]).not.toContain('九 加 五 等于 几');
    expect(cancelTts).toHaveBeenCalled();
  });

  it('静音后不再自动朗读，并把开关记进 localStorage', async () => {
    renderQuiz();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    const muteButton = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('静音')
    ) as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(muteButton);
    });
    await answerStep('4');
    expect(spokenTexts()).toHaveLength(1);
    expect(localStorage.getItem('cc:algorithm:muted')).toBe('1');
    expect(cancelTts).toHaveBeenCalled();
  });

  it('记住上次的静音选择（重挂载后开声前先读设置）', async () => {
    localStorage.setItem('cc:algorithm:muted', '1');
    renderQuiz();
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expect(spokenTexts()).toHaveLength(0);
  });
});
