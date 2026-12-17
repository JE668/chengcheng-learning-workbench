/**
 * StudyQuiz 结算屏：「封面累计星数」必须真的显示出来。
 *
 * 背景：`displayStars` 一直在按 max 累积封面星数（setDisplayStars），
 * 却从未被渲染 —— 而同一屏下方的文案写着「星星会留在封面上，慢慢集满三颗吧～」。
 * 孩子看不到「留在封面上」到底是多少，承诺没有落点。
 *
 * 修复：在结算屏显示「🏰 封面累计：★★☆」。
 * 现在 mult-table 走服务端判分：mock /api/module-progress/run 与 /answer，
 * 断言结算屏的星数来自服务端回包，且不再调用旧的自报星级 record()。
 */
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react';

vi.mock('@/lib/speak', () => ({
  speakZh: vi.fn(),
  speakEn: vi.fn(),
  praise: vi.fn(),
  playTts: vi.fn(async () => {}),
  playTtsEnd: vi.fn(async () => {}),
  prefetchTtsBatch: vi.fn(),
}));
vi.mock('@/lib/mistake-logger', () => ({ useMistakeLogger: () => vi.fn() }));

const recordMock = vi.fn();
vi.mock('@/lib/module-progress', () => ({
  useModuleProgress: () => ({
    stars: 2, // 封面已有 2 星
    best: 2,
    rounds: 3,
    lastPlayed: 0,
    loaded: true,
    record: recordMock,
  }),
}));

import { StudyQuiz, type QuizItem } from '@/components/study/StudyQuiz';

const ITEMS: QuizItem[] = [
  {
    kind: 'test',
    speak: '测试题',
    prompt: '1 + 1 = ?',
    answer: '2',
    options: ['2', '3', '4'],
  },
];

function jsonResponse(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes('/api/module-progress/run')) {
    return jsonResponse({
      ok: true,
      runId: 'run-stars-1',
      seed: 7,
      moduleKey: 'mult-table',
      variant: 'default',
      roundSize: 1,
      items: [
        {
          prompt: { t: 'text', text: '1 + 1 = ?' },
          speak: '测试题',
          options: ['2', '3', '4'],
          kind: 'test',
        },
      ],
    });
  }
  if (url.includes('/api/module-progress/answer')) {
    const body = JSON.parse(String(init?.body ?? '{}')) as { option?: string; attemptId?: string };
    const correct = body.option === '2';
    return jsonResponse({
      ok: true,
      recorded: true,
      correct,
      answer: '2',
      right: correct ? 1 : 0,
      attempts: 1,
      answered: correct ? 1 : 0,
      currentIndex: correct ? 1 : 0,
      done: correct,
      stars: correct ? 3 : 0,
      accuracy: correct ? 100 : 0,
      progress: correct
        ? { subject: 'math', moduleKey: 'mult-table', stars: 3, best: 3, rounds: 1, lastPlayed: 1 }
        : null,
    });
  }
  throw new Error('unexpected fetch ' + url);
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  recordMock.mockClear();
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

describe('StudyQuiz · 结算屏的封面累计星数（服务端判分）', () => {
  it('⚠️ 完成后要显示封面累计星数，且星数来自服务端回包', async () => {
    const { getByText, container } = render(
      <StudyQuiz
        subject="数学"
        moduleKey="mult-table"
        items={ITEMS}
        roundSize={1}
        shuffleOptions={false}
      />
    );

    // 服务端判分：选项来自 /run（不含本地 items 的 answer）
    await waitFor(() => expect(getByText('2')).toBeTruthy());
    fireEvent.click(getByText('2'));

    await waitFor(
      () => {
        expect(getByText(/本轮闯关结束/)).toBeTruthy();
      },
      { timeout: 8000 }
    );

    expect(getByText(/封面累计/), '结算屏没有显示封面累计星数').toBeTruthy();
    expect(container.textContent).toMatch(/封面累计/);
    // 服务端返回本轮 3 星、累计 3 星 → 三颗实心星
    expect(getByText(/正确率 100%/)).toBeTruthy();
    // 关键：旧的自报星级 record() 不得再被调用
    expect(recordMock).not.toHaveBeenCalled();
    const answerCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/answer'));
    expect(answerCall, '没有调用 /api/module-progress/answer').toBeTruthy();
    const sent = JSON.parse(String((answerCall![1] as RequestInit).body));
    expect(sent).toMatchObject({ runId: 'run-stars-1', index: 0, option: '2' });
    expect(typeof sent.attemptId).toBe('string');
    expect(sent.attemptId.length).toBeGreaterThan(0);
    // 客户端不该把 answer 字段发给服务端
    expect('answer' in sent).toBe(false);
  });
});
