import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';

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
    if (url === '/api/mistakes') return jsonResponse({ due, total: due.length });
    if (url === '/api/mistakes/review') return jsonResponse({ ok: true });
    if (url === '/api/tasks/game-complete')
      return jsonResponse({ ok: true, gained: 30, message: '游戏完成，获得 30 积分！' });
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
  it('加载今天的到期错题：第一题 + 选项 + 电量 HUD', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    expect(calls[0].url).toBe('/api/mistakes');
    const btns = options();
    expect(btns).toHaveLength(4);
    expect(btns.map((b) => b.textContent)).toContain('7');
    expect(screen.getByTestId('ga-battery').textContent).toContain('10');
    expect(screen.getByTestId('ga-score').textContent).toContain('积分 0');
    expect(screen.getByTestId('moko-coach')).toBeInTheDocument();
  });

  it('答错一题：立刻显示正确答案，记一次错误复习，并扣电', async () => {
    const calls = installFetch();
    render(<MistakeQuestPage />);
    await screen.findByText(DUE[0].prompt);
    fireEvent.click(within(screen.getByTestId('quest-options')).getByText('6'));
    const fb = await screen.findByTestId('quest-feedback');
    expect(fb.textContent).toContain('正确答案是「7」');
    expect(screen.getByTestId('ga-battery').textContent).toContain('9');
    await waitFor(() => expect(calls.some((c) => c.url === '/api/mistakes/review')).toBe(true));
    const review = calls.find((c) => c.url === '/api/mistakes/review');
    expect(review?.body).toEqual({ id: 11, correct: false, errorType: 'concept' });
    // 答完前不能提前点下一题（选项也要锁住）
    expect(options().every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('两题全对通关：显示答对 2/2 + 得分，并上报 game-complete 领积分', async () => {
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
    expect(result.textContent).toContain('本局得分');
    const reward = await screen.findByTestId('quest-reward');
    expect(reward.textContent).toContain('30 积分');
    const complete = calls.find((c) => c.url === '/api/tasks/game-complete');
    expect(complete?.body?.gameId).toBe('mistake-quest');
    expect(Number(complete?.body?.score)).toBeGreaterThanOrEqual(30);
    // 两题都记了正确复习
    const reviews = calls.filter((c) => c.url === '/api/mistakes/review');
    expect(reviews).toHaveLength(2);
    expect(reviews.map((r) => r.body?.correct)).toEqual([true, true]);
  });

  it('今天没有到期错题时给出空状态，不发 game-complete', async () => {
    const calls = installFetch([]);
    render(<MistakeQuestPage />);
    await screen.findByText(/今天没有到期错题/);
    expect(calls.some((c) => c.url === '/api/tasks/game-complete')).toBe(false);
  });

  it('加载失败给错误态，点重试能恢复', async () => {
    const calls = installFetch(DUE, { failFirst: true });
    render(<MistakeQuestPage />);
    await screen.findByText(/错题本加载失败/);
    fireEvent.click(screen.getByRole('button', { name: /重试/ }));
    await screen.findByText(DUE[0].prompt);
    expect(calls.filter((c) => c.url === '/api/mistakes').length).toBeGreaterThanOrEqual(1);
  });
});
