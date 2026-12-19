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

const MIXED = [
  {
    id: 'py-1',
    kind: 'pinyin',
    subject: '语文',
    prompt: '「妈」的拼音是？',
    options: ['mā', 'má'],
    answer: 0,
    explain: '一声平',
    audioText: '妈',
  },
  {
    id: 'ma-9',
    kind: 'math',
    subject: '数学',
    prompt: '2 + 3 = ?',
    options: ['5', '6'],
    answer: 0,
    explain: '2 + 3 = 5',
  },
  {
    id: 'en-1',
    kind: 'english',
    subject: '英语',
    prompt: '「苹果」用英语怎么说？',
    options: ['apple', 'pear'],
    answer: 0,
    explain: 'apple',
    word: 'apple',
  },
];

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

function stubFetch(postResult?: Record<string, unknown>, questions: unknown[] = QUESTIONS) {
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
        json: async () => ({ completed: false, questions }),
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

  it('三站轨道：按学科切站并标出当前站', async () => {
    stubFetch(undefined, MIXED);
    render(<DailyPracticePage />);
    await screen.findByTestId('quest-rail');
    expect(screen.getByTestId('quest-station-chinese').dataset.state).toBe('current');
    expect(screen.getByTestId('quest-station-math').dataset.state).toBe('todo');
    expect(screen.getByTestId('quest-station-english').dataset.state).toBe('todo');
    expect(screen.getByTestId('quest-step').textContent).toContain('第 1 / 3 题');
    fireEvent.click(screen.getByRole('button', { name: 'mā' }));
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    expect(screen.getByTestId('quest-station-math').dataset.state).toBe('current');
  });

  it('电池是一格一格的：答错掉一格、答对回半格', async () => {
    stubFetch();
    render(<DailyPracticePage />);
    await screen.findByTestId('practice-hud');
    expect(screen.getAllByTestId(/^battery-cell-/)).toHaveLength(10);
    fireEvent.click(await screen.findByRole('button', { name: '8' }));
    expect(screen.getByTestId('battery-cell-9').dataset.filled).toBe('0');
    expect(screen.getByTestId('practice-hud').dataset.battery).toBe('9');
    // 下一题答对：9 - 1 + 0.5 = 8.5，第 9 格（下标 8）是半格
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    expect(screen.getByTestId('battery-cell-8').dataset.filled).toBe('half');
  });

  it('交卷分数取服务端重放值（payload.quest.score），客户端即时账只作回退', async () => {
    stubFetch({
      completed: false,
      subjects: [{ subject: '数学', correct: 2, total: 2, status: 'passed' }],
      quest: {
        score: 999,
        maxStreak: 2,
        battery: 8,
        stations: [{ name: '数学', correct: 2, total: 2, passed: true }],
      },
    });
    render(<DailyPracticePage />);
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: /完成今日一练/ }));
    expect(await screen.findByText(/本局得分：999/)).toBeTruthy();
    // 复盘摘要由服务端三站成绩拼出，不再用客户端 RunStats
    expect(screen.getByText(/数学 2\/2 ✅/)).toBeTruthy();
  });
});
