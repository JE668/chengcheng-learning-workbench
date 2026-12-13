import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import DailyPracticePage from './page';

vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(async () => {}),
  prefetchTtsBatch: vi.fn(),
  toEdgeRate: vi.fn(() => '+0%'),
}));

vi.mock('@/lib/sfx', () => ({
  sfxComplete: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const QUESTIONS = [
  {
    id: 'ma-1-1',
    kind: 'math',
    subject: '数学',
    prompt: '3 + 4 = ?',
    options: ['7', '8'],
    answer: 0,
    explain: '3 + 4 = 7',
  },
  {
    id: 'ma-1-2',
    kind: 'math',
    subject: '数学',
    prompt: '9 - 2 = ?',
    options: ['6', '7'],
    answer: 1,
    explain: '9 - 2 = 7',
  },
];

function stubFetch(postResult?: Record<string, unknown>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/castle/state') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ inventory: { timeglass: 0 } }),
      } as Response;
    }
    if (url === '/api/daily-practice' && !init?.method) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ completed: false, questions: QUESTIONS }),
      } as Response;
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        correct: 2,
        total: 2,
        completed: true,
        subjects: [],
        ...(postResult ?? {}),
      }),
    } as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('每日一练 · 游戏模式（GA 风格）', () => {
  it('渲染 HUD 与场景主题「算式对决」', async () => {
    stubFetch();
    render(<DailyPracticePage />);
    expect(await screen.findByTestId('practice-hud')).toBeTruthy();
    expect(screen.getByTestId('practice-score').textContent).toBe('0');
    expect(await screen.findByText('算式对决')).toBeTruthy();
  });

  it('首答错→重选对：不加分（首答已结算），重选不重复结算', async () => {
    stubFetch();
    render(<DailyPracticePage />);
    const scoreEl = await screen.findByTestId('practice-score');
    const wrong = await screen.findByRole('button', { name: '8' });
    fireEvent.click(wrong);
    expect(scoreEl.textContent).toBe('0');
    const right = await screen.findByRole('button', { name: '7' });
    fireEvent.click(right);
    // 重选不重复结算；答对只 +10（首答已结算，不再加分）
    expect(scoreEl.textContent).toBe('0');
    // 重选另一个错项：首答已结算，分数保持 0（重选只影响通关判定）
    fireEvent.click(screen.getByRole('button', { name: '8' }));
    expect(scoreEl.textContent).toBe('0');
  });

  it('答错不加分、清连击，且打卡协议不变', async () => {
    const fetchMock = stubFetch();
    render(<DailyPracticePage />);
    const scoreEl = await screen.findByTestId('practice-score');
    fireEvent.click(await screen.findByRole('button', { name: '8' }));
    expect(scoreEl.textContent).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    fireEvent.click(await screen.findByRole('button', { name: '6' }));
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /完成今日一练/ }));
    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/daily-practice' &&
        (init as RequestInit | undefined)?.method === 'POST'
    );
    expect(post).toBeTruthy();
    const payload = JSON.parse(String((post?.[1] as RequestInit).body));
    expect(payload.answers).toEqual([0, 1]);
    expect(payload.firstAnswers).toEqual([1, 0]);
  });

  it('答对连续 +10+5=15 连击分；提交后展示本局复盘', async () => {
    stubFetch();
    render(<DailyPracticePage />);
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /完成今日一练/ }));
    expect(await screen.findByText(/本局复盘/)).toBeTruthy();
    expect(screen.getByText(/本局得分：25/)).toBeTruthy();
  });
});
