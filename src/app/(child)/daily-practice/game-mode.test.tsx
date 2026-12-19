import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DailyPracticePage from './page';

vi.mock('@/lib/speak', () => ({
  playTts: vi.fn(async () => {}),
  prefetchTtsBatch: vi.fn(),
  toEdgeRate: vi.fn(() => '+0%'),
}));

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxComplete: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxStar: vi.fn(),
  sfxWrong: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** 每题两个选项，正确答案都是下标 0（文案 '1'），错项 '2'。 */
function makeQ(i: number) {
  return {
    id: 'q-' + i,
    kind: 'math',
    subject: '数学',
    prompt: 'Q' + i,
    options: ['1', '2'],
    answer: 0,
    explain: 'Q' + i,
  };
}

/** 18 题 = 新题组 → 6 关 × 3 题 */
const QUESTIONS_18 = Array.from({ length: 18 }, (_, i) => makeQ(i + 1));
/** 6 题同科 → 回退成 2 关（legacy-0 / legacy-1），每关 3 题 */
const QUESTIONS_6 = Array.from({ length: 6 }, (_, i) => makeQ(i + 1));

function stubFetch(
  postResult: Record<string, unknown> | undefined,
  questions: unknown[],
  post: Record<string, unknown> = {}
) {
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
        ...post,
        ...(postResult ?? {}),
      }),
    } as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** 进第一关：点「开始闯关」 */
async function startQuest() {
  fireEvent.click(await screen.findByTestId('start-quest'));
  await screen.findByTestId('quest-hud');
}

/**
 * 答当前题：数字题现在是拨号盘机关（'1' 对 / '2' 错）——
 * 先把指针拨到该刻度，再按「确认拨号」。
 */
async function answer(text: string) {
  fireEvent.click(await screen.findByRole('button', { name: '拨到 ' + text }));
  fireEvent.click(await screen.findByTestId('dial-confirm'));
}

describe('每日一练 · 闯关模式（GA 风格）', () => {
  it('关卡图渲染 6 关，开始闯关进入第一关', async () => {
    stubFetch(undefined, QUESTIONS_18);
    render(<DailyPracticePage />);
    expect(await screen.findByTestId('stage-map')).toBeTruthy();
    expect(screen.getByTestId('stage-card-pinyin')).toBeTruthy();
    expect(screen.getByTestId('stage-card-boss')).toBeTruthy();
    expect(screen.getByTestId('stage-card-pinyin').dataset.state).toBe('current');
    expect(screen.getByTestId('stage-card-words').dataset.state).toBe('locked');
    await startQuest();
    expect(screen.getByTestId('courage').dataset.count).toBe('3');
    expect(screen.getByTestId('quest-score').textContent).toContain('0');
  });

  it('答错扣 1 点勇气且不加分，题目留在原处可以重选', async () => {
    stubFetch(undefined, QUESTIONS_6);
    render(<DailyPracticePage />);
    await startQuest();
    await answer('2');
    expect(screen.getByTestId('courage').dataset.count).toBe('2');
    expect(screen.getByTestId('quest-score').textContent).toContain('0');
    expect(screen.getAllByText('Q1')).toBeTruthy();
  });

  it('勇气用光只重开本关，再来一次回满 3 点', async () => {
    stubFetch(undefined, QUESTIONS_6);
    render(<DailyPracticePage />);
    await startQuest();
    await answer('2');
    await answer('2');
    await answer('2');
    expect(await screen.findByTestId('stage-failed')).toBeTruthy();
    fireEvent.click(screen.getByTestId('stage-restart'));
    await waitFor(() => expect(screen.getByTestId('courage').dataset.count).toBe('3'));
    expect(screen.getAllByText('Q1')).toBeTruthy();
  });

  it('一关三题首答全对 → 3 星结算并加完美分', async () => {
    stubFetch(undefined, QUESTIONS_6);
    render(<DailyPracticePage />);
    await startQuest();
    await answer('1');
    await screen.findAllByText('Q2');
    await answer('1');
    await screen.findAllByText('Q3');
    await answer('1');
    const clear = await screen.findByTestId('stage-clear', undefined, { timeout: 3000 });
    expect(clear).toBeTruthy();
    expect(screen.getByTestId('stage-clear-stars').dataset.stars).toBe('3');
    // 三题 × 10 分 + 连击奖励 5 分（第二题起）+ 完美奖励 6 分 = 51
    expect(screen.getByTestId('stage-clear-score').textContent).toContain('51');
  });

  it('单关结算点「下一关」进入第二关，勇气与题序重置', async () => {
    stubFetch(undefined, QUESTIONS_6);
    render(<DailyPracticePage />);
    await startQuest();
    await answer('1');
    await screen.findAllByText('Q2');
    await answer('1');
    await screen.findAllByText('Q3');
    await answer('1');
    fireEvent.click(await screen.findByTestId('stage-next', undefined, { timeout: 3000 }));
    await waitFor(() => expect(screen.getByTestId('courage').dataset.count).toBe('3'));
    expect(screen.getAllByText('Q4')).toBeTruthy();
    expect(screen.getByTestId('qdot-0').dataset.state).toBe('current');
  });

  it('打卡协议不变：最后一次选择 + 首次选择都上报', async () => {
    const fetchMock = stubFetch(undefined, QUESTIONS_6);
    render(<DailyPracticePage />);
    await startQuest();
    // 第 1 题先错后对：answers=0，firstAnswers=1
    await answer('2');
    await answer('1');
    await screen.findAllByText('Q2');
    await answer('1');
    await screen.findAllByText('Q3');
    await answer('1');
    fireEvent.click(await screen.findByTestId('stage-next', undefined, { timeout: 3000 }));
    await screen.findAllByText('Q4');
    for (const label of ['Q4', 'Q5', 'Q6']) {
      await answer('1');
      if (label !== 'Q6') await screen.findAllByText(label === 'Q4' ? 'Q5' : 'Q6');
    }
    fireEvent.click(await screen.findByTestId('stage-next', undefined, { timeout: 3000 }));
    await screen.findByTestId('quest-finish', undefined, { timeout: 5000 });
    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/daily-practice' &&
        (init as RequestInit | undefined)?.method === 'POST'
    );
    expect(post).toBeTruthy();
    const payload = JSON.parse(String((post?.[1] as RequestInit).body));
    expect(payload.answers).toEqual([0, 0, 0, 0, 0, 0]);
    expect(payload.firstAnswers).toEqual([1, 0, 0, 0, 0, 0]);
    expect(payload.responseMs).toHaveLength(6);
  }, 30000);

  it('结算分数取服务端重放值，再叠加通关奖励', async () => {
    stubFetch(
      {
        completed: false,
        subjects: [{ subject: '数学', correct: 3, total: 3, status: 'passed' }],
        quest: {
          score: 999,
          maxStreak: 3,
          battery: 3,
          stations: [{ name: '数学', correct: 3, total: 3, passed: true }],
        },
      },
      QUESTIONS_6
    );
    render(<DailyPracticePage />);
    await startQuest();
    await answer('1');
    await screen.findAllByText('Q2');
    await answer('1');
    await screen.findAllByText('Q3');
    await answer('1');
    fireEvent.click(await screen.findByTestId('stage-next', undefined, { timeout: 3000 }));
    await screen.findAllByText('Q4');
    await answer('1');
    await screen.findAllByText('Q5');
    await answer('1');
    await screen.findAllByText('Q6');
    await answer('1');
    fireEvent.click(await screen.findByTestId('stage-next', undefined, { timeout: 3000 }));
    await screen.findByTestId('quest-finish', undefined, { timeout: 5000 });
    // 服务端重放 999 + RUN_CLEAR_BONUS 12
    expect(screen.getByTestId('finish-score').textContent).toContain('1011');
    expect(screen.getByTestId('finish-summary').textContent).toContain('数学 3/3 ✅');
  }, 30000);
});
