import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FinalReviewApp from './FinalReviewApp';
import {
  getLevel,
  levelsBySubject,
  runSeed,
  startRun,
  type FinalReviewLevel,
} from '@/lib/final-review';
import { resetProgress } from '@/lib/final-review/progress';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

/** 组件第 attempt 次开局时，选项洗牌后的确定答案下标（与组件同一套 seed）。 */
function answerAt(level: FinalReviewLevel, attempt: number, index: number) {
  const run = startRun(level, runSeed(level.id, attempt));
  return run.questions[index].answer;
}

function level(id: string): FinalReviewLevel {
  const l = getLevel(id);
  if (!l) throw new Error('missing level ' + id);
  return l;
}

describe('期末冲刺（答题 / 闯关）', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgress();
  });

  it('地图：默认数学 12 关（10 专项 + 2 模拟卷），进度为 0', () => {
    render(<FinalReviewApp />);
    expect(screen.getByTestId('final-review-map')).toBeInTheDocument();
    for (const l of levelsBySubject('math')) {
      expect(screen.getByTestId(`final-review-level-${l.id}`)).toBeInTheDocument();
    }
    expect(levelsBySubject('math')).toHaveLength(12);
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('0');
    expect(screen.getByTestId('final-review-stars').textContent).toBe('0');
    expect(screen.getByText(/并非原卷/)).toBeInTheDocument();
  });

  it('切到语文：显示 8 关，模拟卷文案为语文', async () => {
    const user = userEvent.setup();
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-tab-chinese'));
    expect(screen.getByTestId('final-review-tab-chinese')).toHaveAttribute('aria-selected', 'true');
    for (const l of levelsBySubject('chinese')) {
      expect(screen.getByTestId(`final-review-level-${l.id}`)).toBeInTheDocument();
    }
    expect(levelsBySubject('chinese')).toHaveLength(8);
    expect(screen.queryByTestId('final-review-level-math-01')).toBeNull();
  });

  it('答错立刻给正确答案与解析，答对给鼓励，可进入下一题', async () => {
    const user = userEvent.setup();
    const lv = level('math-01');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-01'));
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 12 题');
    const q0 = startRun(lv, runSeed(lv.id, 1)).questions[0];
    const wrong = (q0.answer + 1) % q0.options.length;
    await user.click(screen.getByTestId(`option-${wrong}`));
    const fb = screen.getByTestId('answer-feedback');
    expect(fb.textContent).toContain('再想一想');
    expect(fb.textContent).toContain(q0.options[q0.answer]);
    expect(fb.textContent).toContain(q0.explain);
    expect(screen.getByTestId(`option-${q0.answer}`)).toHaveAttribute('data-state', 'correct');
    expect(screen.getByTestId(`option-${wrong}`)).toHaveAttribute('data-state', 'wrong');
    expect(screen.getByTestId(`option-${q0.answer}`)).toBeDisabled();
    await user.click(screen.getByTestId('next-question'));
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 2 / 12 题');
    const right = answerAt(lv, 1, 1);
    await user.click(screen.getByTestId(`option-${right}`));
    expect(screen.getByTestId('answer-feedback').textContent).toContain('答对啦');
  });

  it('全对通关：3 星、完美结算、最近五次成绩、地图进度更新', async () => {
    const user = userEvent.setup();
    const lv = level('math-03');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-03'));
    for (let i = 0; i < lv.questions.length; i += 1) {
      await user.click(screen.getByTestId(`option-${answerAt(lv, 1, i)}`));
      const btn = screen.getByTestId('next-question');
      if (i === lv.questions.length - 1) expect(btn.textContent).toContain('看成绩');
      await user.click(btn);
    }
    expect(screen.getByTestId('final-review-result')).toBeInTheDocument();
    expect(screen.getByTestId('result-score').textContent).toContain(
      `答对 ${lv.questions.length} / ${lv.questions.length} 题`
    );
    expect(screen.getByTestId('result-stars').textContent).toBe('★★★');
    expect(screen.getByTestId('result-perfect')).toBeInTheDocument();
    expect(screen.queryByTestId('wrong-review')).toBeNull();
    expect(screen.getByTestId('recent-results').textContent).toContain(
      `${lv.questions.length}/${lv.questions.length}`
    );
    expect(screen.getByTestId('recent-results').textContent).toContain('★★★');
    await user.click(screen.getByTestId('back-to-map'));
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('1');
    expect(screen.getByTestId('final-review-stars').textContent).toBe('3');
    expect(screen.getByTestId('final-review-level-math-03')).toHaveAttribute('data-stars', '3');
  });

  it('有错题：结算列出错题本，再练一次回到第 1 题且记录仍保留', async () => {
    const user = userEvent.setup();
    const lv = level('math-02');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-02'));
    const total = lv.questions.length;
    for (let i = 0; i < total; i += 1) {
      const right = answerAt(lv, 1, i);
      const pick = i === 0 ? (right + 1) % lv.questions[i].options.length : right;
      await user.click(screen.getByTestId(`option-${pick}`));
      await user.click(screen.getByTestId('next-question'));
    }
    expect(screen.getByTestId('final-review-result')).toBeInTheDocument();
    expect(screen.getByTestId('result-stars').textContent).toBe('★★☆');
    const wrong = screen.getByTestId('wrong-review');
    expect(wrong.textContent).toContain('错题小本本（1 题）');
    const q0 = startRun(lv, runSeed(lv.id, 1)).questions[0];
    expect(wrong.textContent).toContain(q0.prompt);
    expect(wrong.textContent).toContain(q0.explain);
    await user.click(screen.getByTestId('retry-level'));
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 12 题');
    expect(screen.queryByTestId('answer-feedback')).toBeNull();
    // 第二次开局换一套种子：选项内容不变，但排列顺序与第一次不同
    const opts1 = startRun(lv, runSeed(lv.id, 1)).questions[0].options;
    const opts2 = startRun(lv, runSeed(lv.id, 2)).questions[0].options;
    expect(opts2).not.toEqual(opts1);
  });

  it('答题中点返回地图，不写记录', async () => {
    const user = userEvent.setup();
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-01'));
    await user.click(screen.getByTestId('quiz-back'));
    expect(screen.getByTestId('final-review-map')).toBeInTheDocument();
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('0');
  });

  it('结算页的下一关直接进入下一关第 1 题', async () => {
    const user = userEvent.setup();
    const lv = level('math-10');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-10'));
    for (let i = 0; i < lv.questions.length; i += 1) {
      await user.click(screen.getByTestId(`option-${answerAt(lv, 1, i)}`));
      await user.click(screen.getByTestId('next-question'));
    }
    const nextBtn = screen.getByTestId('next-level');
    expect(nextBtn.textContent).toContain('模拟卷');
    await user.click(nextBtn);
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 16 题');
    expect(screen.getByText(/模拟卷 A/)).toBeInTheDocument();
  });

  it('地图：每一关都有基础与提升两档入口，初始统计为 0', () => {
    render(<FinalReviewApp />);
    for (const l of levelsBySubject('math')) {
      const basic = screen.getByTestId(`final-review-level-${l.id}`);
      const adv = screen.getByTestId(`final-review-level-${l.id}-advanced`);
      expect(basic).toHaveAttribute('data-difficulty', 'basic');
      expect(adv).toHaveAttribute('data-difficulty', 'advanced');
      expect(basic).toHaveAttribute('data-stars', '0');
      expect(adv).toHaveAttribute('data-stars', '0');
      expect(l.questions.length).toBe(l.kind === 'paper' ? 16 : 12);
      expect(l.advancedQuestions?.length).toBe(l.kind === 'paper' ? 8 : 6);
    }
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('0');
    expect(screen.getByTestId('final-review-cleared-advanced').textContent).toBe('0');
    expect(screen.getByTestId('final-review-stars').textContent).toBe('0');
  });

  it('基础模式：答题页带「基础」难度徽章，答完全对结算带基础标记', async () => {
    const user = userEvent.setup();
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-01'));
    expect(screen.getByTestId('quiz-difficulty').textContent).toContain('基础');
    expect(screen.getByTestId('quiz-difficulty')).toHaveAttribute('data-difficulty', 'basic');
    await user.click(screen.getByTestId('quiz-back'));
    expect(screen.getByTestId('final-review-map')).toBeInTheDocument();
  });

  it('提升模式：只考提升题池，全对得 3 星，进度与基础分开记', async () => {
    const user = userEvent.setup();
    const lv = level('chinese-05');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-tab-chinese'));
    await user.click(screen.getByTestId('final-review-level-chinese-05-advanced'));
    expect(screen.getByTestId('quiz-difficulty').textContent).toContain('提升');
    expect(screen.getByTestId('quiz-difficulty')).toHaveAttribute('data-difficulty', 'advanced');
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 6 题');
    const run = startRun(lv, runSeed(lv.id, 1, 'advanced'), 'advanced');
    expect(run.questions.map((q) => q.id)).toEqual(lv.advancedQuestions!.map((q) => q.id));
    for (let i = 0; i < run.questions.length; i += 1) {
      await user.click(screen.getByTestId(`option-${run.questions[i].answer}`));
      await user.click(screen.getByTestId('next-question'));
    }
    expect(screen.getByTestId('final-review-result')).toBeInTheDocument();
    expect(screen.getByTestId('result-difficulty').textContent).toContain('提升');
    expect(screen.getByTestId('result-difficulty')).toHaveAttribute('data-difficulty', 'advanced');
    expect(screen.getByTestId('result-score').textContent).toContain('答对 6 / 6 题');
    expect(screen.getByTestId('result-stars').textContent).toBe('★★★');
    expect(screen.getByTestId('recent-results').textContent).toContain('6/6');
    await user.click(screen.getByTestId('back-to-map'));
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('0');
    expect(screen.getByTestId('final-review-cleared-advanced').textContent).toBe('1');
    expect(screen.getByTestId('final-review-stars').textContent).toBe('3');
    expect(screen.getByTestId('final-review-level-chinese-05-advanced')).toHaveAttribute(
      'data-stars',
      '3'
    );
    expect(screen.getByTestId('final-review-level-chinese-05')).toHaveAttribute('data-stars', '0');
  });

  it('提升模式结算：再练一次仍是提升题池，下一关进入下一关「提升」', async () => {
    const user = userEvent.setup();
    const lv = level('math-01');
    render(<FinalReviewApp />);
    await user.click(screen.getByTestId('final-review-level-math-01-advanced'));
    const run = startRun(lv, runSeed(lv.id, 1, 'advanced'), 'advanced');
    for (let i = 0; i < run.questions.length; i += 1) {
      await user.click(screen.getByTestId(`option-${run.questions[i].answer}`));
      await user.click(screen.getByTestId('next-question'));
    }
    expect(screen.getByTestId('result-difficulty').textContent).toContain('提升');
    await user.click(screen.getByTestId('retry-level'));
    expect(screen.getByTestId('quiz-difficulty')).toHaveAttribute('data-difficulty', 'advanced');
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 6 题');
    // 再练一次：同一提升题池，但选项顺序按第 2 次尝试的种子重排
    const second = startRun(lv, runSeed(lv.id, 2, 'advanced'), 'advanced');
    expect(second.questions[0].options).not.toEqual(run.questions[0].options);
    for (let i = 0; i < second.questions.length; i += 1) {
      await user.click(screen.getByTestId(`option-${second.questions[i].answer}`));
      await user.click(screen.getByTestId('next-question'));
    }
    const nextBtn = screen.getByTestId('next-level');
    expect(nextBtn.textContent).toContain('比多比少');
    await user.click(nextBtn);
    expect(screen.getByTestId('quiz-progress-text').textContent).toBe('第 1 / 6 题');
    expect(screen.getByTestId('quiz-difficulty')).toHaveAttribute('data-difficulty', 'advanced');
    expect(screen.getByTestId('quiz-difficulty').textContent).toContain('提升');
    expect(screen.getByText(/比多比少/)).toBeInTheDocument();
  });

  it('基础与提升最近五次成绩互不串台', async () => {
    const user = userEvent.setup();
    render(<FinalReviewApp />);
    const lv = level('math-02');
    // 先在提升模式全对（6/6）
    await user.click(screen.getByTestId('final-review-level-math-02-advanced'));
    const advRun = startRun(lv, runSeed(lv.id, 1, 'advanced'), 'advanced');
    for (const q of advRun.questions) {
      await user.click(screen.getByTestId(`option-${q.answer}`));
      await user.click(screen.getByTestId('next-question'));
    }
    expect(screen.getByTestId('recent-results').textContent).toContain('6/6');
    await user.click(screen.getByTestId('back-to-map'));
    // 再在基础模式全对（12/12）
    await user.click(screen.getByTestId('final-review-level-math-02'));
    const basicRun = startRun(lv, runSeed(lv.id, 1, 'basic'), 'basic');
    for (const q of basicRun.questions) {
      await user.click(screen.getByTestId(`option-${q.answer}`));
      await user.click(screen.getByTestId('next-question'));
    }
    expect(screen.getByTestId('recent-results').textContent).toContain('12/12');
    expect(screen.getByTestId('recent-results').textContent).not.toContain('6/6');
    await user.click(screen.getByTestId('back-to-map'));
    expect(screen.getByTestId('final-review-cleared').textContent).toBe('1');
    expect(screen.getByTestId('final-review-cleared-advanced').textContent).toBe('1');
    expect(screen.getByTestId('final-review-stars').textContent).toBe('6');
    expect(screen.getByTestId('final-review-level-math-02')).toHaveAttribute('data-stars', '3');
    expect(screen.getByTestId('final-review-level-math-02-advanced')).toHaveAttribute(
      'data-stars',
      '3'
    );
  });
});
