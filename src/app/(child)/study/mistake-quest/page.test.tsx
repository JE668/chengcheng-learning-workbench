import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';

vi.mock('next/image', () => ({
  __esModule: true,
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
vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(async () => {}),
  playTtsEnd: vi.fn(async () => {}),
  playTtsWithResult: vi.fn(async () => true),
  cancelTts: vi.fn(),
  prefetchTts: vi.fn(),
  prefetchTtsBatch: vi.fn(),
  prefetchStaticAudio: vi.fn(),
  speakZh: vi.fn(),
  speakEn: vi.fn(),
  speakPinyin: vi.fn(),
  praise: vi.fn(),
}));

import MistakeQuestPage from '@/app/(child)/study/mistake-quest/page';

const DUE = [
  {
    id: 11,
    subject: '数学',
    kind: '口算',
    prompt: '3 + 4 = ?',
    answer: '7',
    wrong: '6',
    source_module: null,
  },
  {
    id: 12,
    subject: '语文',
    kind: '拼音',
    prompt: '「好」的拼音？',
    answer: 'hǎo',
    wrong: 'hào',
    source_module: null,
  },
];

interface FetchCall {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as unknown as Response;
}

function installFetch(due: unknown[] = DUE, opts: { failFirst?: boolean } = {}) {
  const calls: FetchCall[] = [];
  let failed = false;
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (opts.failFirst && !failed) {
      failed = true;
      throw new Error('offline');
    }
    const method = init?.method ?? 'GET';
    let body: Record<string, unknown> | null = null;
    try {
      body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    calls.push({ url, method, body });
    if (url === '/api/mistake-quest/run') {
      // 服务端只回不含答案的题面（QuestPublicQuestion）
      const questions = (due as typeof DUE).map((q) => ({
        id: q.id,
        subject: q.subject,
        kind: q.kind,
        prompt: q.prompt,
        options: [q.answer, q.wrong ?? '—'],
        sourceModule: null,
      }));
      return jsonResponse({
        ok: true,
        runId: questions.length ? 'run-1' : null,
        gameId: 'mistake-quest',
        level: 1,
        seed: 7,
        dueTotal: questions.length,
        questions,
      });
    }
    if (url === '/api/mistake-quest/answer') {
      const i = Number(body?.index);
      const option = String(body?.option);
      const q = (due as typeof DUE)[i];
      return jsonResponse({
        ok: true,
        index: i,
        action: option,
        correct: !!q && option === q.answer,
        answer: q?.answer ?? '',
        wrong: q?.wrong ?? null,
        recorded: true,
      });
    }
    if (url === '/api/mistake-quest/finish') {
      return jsonResponse({
        ok: true,
        runId: 'run-1',
        gameId: 'mistake-quest',
        score: 55,
        correct: 2,
        total: 2,
        gained: 55,
        balance: 100,
        message: '游戏完成，获得 55 积分！',
      });
    }
    return jsonResponse({ error: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

function options(): HTMLElement[] {
  return within(screen.getByTestId('quest-options')).getAllByRole('button');
}

beforeEach(() => {
  window.history.replaceState({}, '', '/study/mistake-quest?seed=7');
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

describe('错题闯关页', () => {
  it('向服务端开一局：带回 ?seed，只拿回不含答案的题面 + 电量 HUD', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    expect(calls[0].url).toBe('/api/mistake-quest/run');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toEqual({ seed: 7 });
    const btns = options();
    expect(btns).toHaveLength(2);
    expect(btns.map((b) => b.textContent)).toContain('7');
    expect(screen.getByTestId('ga-battery').textContent).toContain('10');
    expect(screen.getByTestId('ga-score').textContent).toContain('积分 0');
    expect(screen.getByTestId('moko-coach')).toBeInTheDocument();
    // 作答前不显示答案反馈
    expect(screen.queryByTestId('quest-feedback')).toBeNull();
  });

  it('答错一题：服务端判定后显示正确答案，扣电；不再直连 /api/mistakes/review', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText('6'));
    const fb = await screen.findByTestId('quest-feedback');
    expect(fb.textContent).toContain('正确答案是「7」');
    expect(screen.getByTestId('ga-battery').textContent).toContain('9');
    const answer = calls.find((c) => c.url === '/api/mistake-quest/answer');
    expect(answer?.body).toEqual({ runId: 'run-1', index: 0, option: '6' });
    expect(calls.some((c) => c.url === '/api/mistakes/review')).toBe(false);
    // 答完前不能提前点下一题（选项也要锁住）
    expect(options().every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('两题全对通关：显示答对 2/2 + 得分，交卷只传 runId 由服务端重放算分', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText(DUE[0].answer));
    await screen.findByText(/答对啦/);
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    await screen.findByText(DUE[1].prompt);
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText(DUE[1].answer));
    await screen.findByText(/答对啦/);
    fireEvent.click(screen.getByRole('button', { name: /看看闯关成绩/ }));
    const result = await screen.findByTestId('quest-result');
    expect(result.textContent).toContain('答对 2 / 2 题');
    const reward = await screen.findByTestId('quest-reward');
    expect(reward.textContent).toContain('55 积分');
    const finish = calls.find((c) => c.url === '/api/mistake-quest/finish');
    expect(finish?.body).toEqual({ runId: 'run-1' });
    const answers = calls.filter((c) => c.url === '/api/mistake-quest/answer');
    expect(answers.map((a) => a.body)).toEqual([
      { runId: 'run-1', index: 0, option: '7' },
      { runId: 'run-1', index: 1, option: 'hǎo' },
    ]);
  });

  it('今天没有到期错题时给出空状态，不开局也不交卷', async () => {
    const calls = installFetch([]);
    render(<MistakeQuestPage />);
    await screen.findByText(/今天没有到期错题/);
    expect(calls.some((c) => c.url === '/api/mistake-quest/finish')).toBe(false);
    expect(calls.some((c) => c.url === '/api/mistake-quest/answer')).toBe(false);
  });

  it('加载失败给错误态，点重试能恢复', async () => {
    const calls = installFetch(DUE, { failFirst: true });
    render(<MistakeQuestPage />);
    await screen.findByText(/错题本加载失败/);
    fireEvent.click(screen.getByRole('button', { name: /重试/ }));
    await screen.findByText(DUE[0].prompt);
    expect(calls.filter((c) => c.url === '/api/mistake-quest/run').length).toBeGreaterThanOrEqual(
      1
    );
  });

  it('作答请求失败：提示重试，再点一次成功且只扣一次电', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    let failOnce = true;
    const baseFetch = globalThis.fetch as unknown as (
      i: RequestInfo | URL,
      init?: RequestInit
    ) => Promise<Response>;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/mistake-quest/answer' && failOnce) {
        failOnce = false;
        throw new Error('offline');
      }
      return baseFetch(input, init);
    });
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText('6'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('答案没有送到');
    expect(screen.queryByTestId('quest-feedback')).toBeNull();
    // 选项解锁可重试
    expect(options().some((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText('6'));
    const fb = await screen.findByTestId('quest-feedback');
    expect(fb.textContent).toContain('正确答案是「7」');
    expect(screen.getByTestId('ga-battery').textContent).toContain('9');
    expect(calls.filter((c) => c.url === '/api/mistake-quest/answer')).toHaveLength(1);
  });
});
