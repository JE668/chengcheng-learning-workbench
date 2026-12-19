import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMove, parseBoard } from '@/lib/xiangqi/board';
import { LESSONS, PUZZLES, lessonsOf, puzzleById } from '@/lib/xiangqi/lessons';
import { blackReply, firstMate } from '@/lib/xiangqi/puzzle-session';
import { resetProgress } from '@/lib/xiangqi/progress';
import XiangqiStudio from './XiangqiStudio';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

const TOTAL = LESSONS.length + PUZZLES.length;

function needPuzzle(id: string) {
  const found = puzzleById(id);
  if (!found) throw new Error('missing puzzle: ' + id);
  return found;
}

describe('象棋学堂', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgress();
  });

  it('首屏是五个单元 tab + 当前单元的课 + 杀法闯关，进度从 0 开始', () => {
    render(<XiangqiStudio />);
    expect(screen.getByTestId('xq-studio')).toBeInTheDocument();
    expect(screen.getByText('0 / ' + TOTAL)).toBeInTheDocument();
    for (const key of ['basics', 'notation', 'opening', 'tactics', 'mate']) {
      expect(screen.getByTestId('xq-unit-' + key)).toBeInTheDocument();
    }
    expect(screen.getByTestId('xq-unit-basics')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('xq-unit-notation')).not.toHaveAttribute('data-active');
    expect(screen.getByTestId('xq-item-' + lessonsOf('basics')[0].id)).toBeInTheDocument();
    expect(screen.getByTestId('xq-puzzle-' + PUZZLES[0].id)).toHaveAttribute('data-done', 'false');
  });

  it('切到别的单元就换成那个单元的课', async () => {
    const user = userEvent.setup();
    render(<XiangqiStudio />);
    const notationFirst = lessonsOf('notation')[0];
    expect(screen.queryByTestId('xq-item-' + notationFirst.id)).toBeNull();
    await user.click(screen.getByTestId('xq-unit-notation'));
    expect(screen.getByTestId('xq-unit-notation')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('xq-item-' + notationFirst.id)).toBeInTheDocument();
  });

  it('基础单元顶部有七种棋子的图鉴，点一张直接进那一课', async () => {
    const user = userEvent.setup();
    render(<XiangqiStudio />);
    const guide = screen.getByTestId('xq-guide');
    expect(guide).toBeInTheDocument();
    for (const key of ['rook', 'knight', 'cannon', 'pawn', 'advisor', 'elephant', 'king']) {
      expect(screen.getByTestId('xq-guide-' + key)).toHaveAttribute('data-done', 'false');
    }
    expect(screen.getByTestId('xq-guide-advisor')).toHaveTextContent('士');
    await user.click(screen.getByTestId('xq-guide-advisor'));
    expect(screen.getByTestId('xq-lesson')).toHaveTextContent('士：九宫里斜着走一格');
  });

  it('图鉴只在基础单元出现，别的单元不重复占位', async () => {
    const user = userEvent.setup();
    render(<XiangqiStudio />);
    expect(screen.getByTestId('xq-guide')).toBeInTheDocument();
    await user.click(screen.getByTestId('xq-unit-opening'));
    expect(screen.queryByTestId('xq-guide')).toBeNull();
  });

  it('看一课：下一步逐步走棋，走完给要诀，学会了就记账并回列表', async () => {
    const user = userEvent.setup();
    const lesson = lessonsOf('basics').find((l) => l.steps.length > 0) ?? lessonsOf('basics')[0];
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-item-' + lesson.id));
    expect(screen.getByTestId('xq-lesson')).toBeInTheDocument();
    expect(screen.getByTestId('xq-say').textContent).toContain('0 / ' + lesson.steps.length);
    expect(screen.getByTestId('xq-prev')).toBeDisabled();
    expect(screen.queryByTestId('xq-takeaway')).toBeNull();
    for (let i = 0; i < lesson.steps.length; i++) {
      await user.click(screen.getByTestId('xq-next'));
    }
    expect(screen.getByTestId('xq-say').textContent).toContain(
      '第 ' + lesson.steps.length + ' / ' + lesson.steps.length
    );
    expect(screen.getByTestId('xq-takeaway').textContent).toContain(lesson.takeaway);
    await user.click(screen.getByTestId('xq-done'));
    expect(screen.getByTestId('xq-item-' + lesson.id)).toHaveAttribute('data-done', 'true');
    expect(screen.getByTestId('xq-item-' + lesson.id).textContent).toContain('已学会');
    expect(screen.getByText('1 / ' + TOTAL)).toBeInTheDocument();
  });

  it('一步杀：点红车看到绿点，点中路就绝杀并记账', async () => {
    const user = userEvent.setup();
    const puzzle = needPuzzle('che-bing');
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-puzzle-che-bing'));
    expect(screen.getByTestId('xq-puzzle')).toBeInTheDocument();
    expect(screen.getByTestId('xq-tip')).toHaveAttribute('data-won', 'false');
    await user.click(screen.getByTestId('xq-cell-2-0'));
    expect(screen.getByTestId('xq-cell-2-0')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('xq-cell-2-4')).toHaveAttribute('data-target', 'true');
    await user.click(screen.getByTestId('xq-cell-2-4'));
    expect(screen.getByTestId('xq-tip')).toHaveAttribute('data-won', 'true');
    expect(screen.getByTestId('xq-tip').textContent).toContain('绝杀');
    expect(screen.getByTestId('xq-moves').textContent).toContain('车九平五');
    expect(screen.getByTestId('xq-cell-2-4')).toHaveAttribute('data-piece', 'redR');
    expect(puzzle).toBeTruthy();
  });

  it('乱走一手：盘面不动，提示说清为什么', async () => {
    const user = userEvent.setup();
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-puzzle-che-bing'));
    await user.click(screen.getByTestId('xq-cell-2-0'));
    await user.click(screen.getByTestId('xq-cell-2-1'));
    expect(screen.getByTestId('xq-tip')).toHaveAttribute('data-won', 'false');
    expect(screen.getByTestId('xq-tip').textContent).toContain('躲');
    expect(screen.getByTestId('xq-cell-2-1')).toHaveAttribute('data-piece', 'none');
    expect(screen.getByTestId('xq-tries').textContent).toContain('试了 1 手');
  });

  it('两步杀：第一手逼位后黑方自动应一手，第二手补刀才算解出', async () => {
    const user = userEvent.setup();
    const puzzle = needPuzzle('shuang-che');
    const start = parseBoard(puzzle.board);
    const first = { from: { r: 2, c: 0 }, to: { r: 2, c: 4 } };
    const afterFirst = applyMove(start, first);
    const reply = blackReply(afterFirst);
    expect(reply).not.toBeNull();
    const afterReply = applyMove(afterFirst, reply!);
    const mate = firstMate(afterReply);
    expect(mate).not.toBeNull();
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-puzzle-shuang-che'));
    await user.click(screen.getByTestId('xq-cell-2-0'));
    await user.click(screen.getByTestId('xq-cell-2-4'));
    expect(screen.getByTestId('xq-tip')).toHaveAttribute('data-won', 'false');
    expect(screen.getByTestId('xq-tip').textContent).toContain('黑方');
    await user.click(screen.getByTestId('xq-cell-' + mate!.from.r + '-' + mate!.from.c));
    await user.click(screen.getByTestId('xq-cell-' + mate!.to.r + '-' + mate!.to.c));
    expect(screen.getByTestId('xq-tip')).toHaveAttribute('data-won', 'true');
  });

  it('两步杀看答案时，把黑方的应手和补刀一起讲出来', async () => {
    const user = userEvent.setup();
    const puzzle = needPuzzle('che-bing-tui');
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-puzzle-che-bing-tui'));
    await user.click(screen.getByTestId('xq-answer'));
    expect(screen.getByTestId('xq-answer-text').textContent).toContain(puzzle.answer);
    const first = screen.getByTestId('xq-branch-0');
    expect(first).toHaveAttribute('data-kind', 'reply');
    expect(first.textContent).toContain('将5进1');
    expect(screen.getByTestId('xq-branch-1').textContent).toContain('将5平6');
  });

  it('提示和看答案都能展开，重来把盘面复原', async () => {
    const user = userEvent.setup();
    const puzzle = needPuzzle('che-bing');
    render(<XiangqiStudio />);
    await user.click(screen.getByTestId('xq-puzzle-che-bing'));
    expect(screen.queryByTestId('xq-hint-text')).toBeNull();
    await user.click(screen.getByTestId('xq-hint'));
    expect(screen.getByTestId('xq-hint-text').textContent).toContain(puzzle.hint);
    await user.click(screen.getByTestId('xq-answer'));
    expect(screen.getByTestId('xq-answer-text').textContent).toContain(puzzle.answer);
    expect(screen.getByTestId('xq-branches')).toBeInTheDocument();
    expect(screen.getByTestId('xq-branch-0').textContent).toContain('车九进二');
    expect(screen.getByTestId('xq-branch-0')).toHaveAttribute('data-kind', 'trap');
    await user.click(screen.getByTestId('xq-cell-2-0'));
    await user.click(screen.getByTestId('xq-cell-2-1'));
    await user.click(screen.getByTestId('xq-reset'));
    expect(screen.getByTestId('xq-cell-2-0')).toHaveAttribute('data-piece', 'redR');
    expect(screen.getByTestId('xq-cell-2-1')).toHaveAttribute('data-piece', 'none');
    expect(screen.getByTestId('xq-tries').textContent).toContain('试了 0 手');
  });
});
