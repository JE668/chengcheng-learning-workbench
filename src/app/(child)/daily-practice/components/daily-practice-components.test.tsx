import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { AnswerOptions } from './AnswerOptions';
import { CheckInSubmit } from './CheckInSubmit';
import { PracticeHud } from './PracticeHud';
import { QuestRail } from './QuestRail';

afterEach(cleanup);

const mathQuestion: PracticeQuestion = {
  id: 'math-1',
  kind: 'math',
  subject: '数学',
  prompt: '1 + 1 = ?',
  options: ['1', '2', '3'],
  answer: 1,
  explain: '一加一等于二',
};

describe('每日一练答题组件', () => {
  it('答对后锁定选项并显示解析', () => {
    const onChoose = vi.fn();
    render(
      <AnswerOptions question={mathQuestion} selectedIndex={1} praise={null} onChoose={onChoose} />
    );

    const correct = screen.getByRole('button', { name: '2' });
    const wrong = screen.getByRole('button', { name: '3' });

    expect((correct as HTMLButtonElement).disabled).toBe(true);
    expect((wrong as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/答对啦/).textContent).toContain('一加一等于二');
  });

  it('答错后仍可重选，点击会把选项交给上层状态机', () => {
    const onChoose = vi.fn();
    render(
      <AnswerOptions question={mathQuestion} selectedIndex={0} praise={null} onChoose={onChoose} />
    );

    const anotherOption = screen.getByRole('button', { name: '3' });
    fireEvent.click(anotherOption);

    expect(anotherOption.hasAttribute('disabled')).toBe(false);
    expect(onChoose).toHaveBeenCalledWith(2);
    expect(screen.getByText(/再想想/)).toBeTruthy();
  });
});

describe('每日一练打卡提交组件', () => {
  it('未答题时禁用下一题，最后一题点击提交', () => {
    const onNext = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <CheckInSubmit
        index={0}
        total={2}
        currentAnswered={false}
        allAnswered={false}
        submitting={false}
        onPrevious={vi.fn()}
        onNext={onNext}
        onSubmit={onSubmit}
      />
    );

    const next = screen.getByRole('button', { name: '下一题 ›' });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(next);
    expect(onNext).not.toHaveBeenCalled();

    rerender(
      <CheckInSubmit
        index={1}
        total={2}
        currentAnswered
        allAnswered
        submitting={false}
        onPrevious={vi.fn()}
        onNext={onNext}
        onSubmit={onSubmit}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '✅ 完成今日一练' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});

describe('每日一练闯关轨道与电量格', () => {
  it('三站轨道：已过的站打勾、当前站高亮、题号实时', () => {
    render(
      <QuestRail
        index={2}
        total={7}
        stations={[
          {
            key: 'chinese',
            name: '语文',
            icon: '📖',
            grad: 'from-moko-pink to-moko-rose',
            total: 3,
            correct: 3,
            passed: true,
            current: false,
          },
          {
            key: 'math',
            name: '数学',
            icon: '🔢',
            grad: 'from-moko-blue to-sky-400',
            total: 3,
            correct: 1,
            passed: false,
            current: true,
          },
        ]}
      />
    );
    expect(screen.getByTestId('quest-step').textContent).toContain('第 3 / 7 题');
    expect(screen.getByTestId('quest-station-chinese').dataset.state).toBe('passed');
    expect(screen.getByTestId('quest-station-math').dataset.state).toBe('current');
    expect(screen.getByTestId('quest-station-chinese').textContent).toContain('3/3');
    expect(screen.getByTestId('quest-station-chinese').textContent).toContain('✅');
  });

  it('电量格：10 格电池，半格标 half、空格标 0', () => {
    render(<PracticeHud battery={7.5} maxBattery={10} score={25} streak={3} />);
    const cells = screen.getAllByTestId(/^battery-cell-/);
    expect(cells).toHaveLength(10);
    expect(cells[6].dataset.filled).toBe('1');
    expect(cells[7].dataset.filled).toBe('half');
    expect(cells[9].dataset.filled).toBe('0');
    expect(screen.getByTestId('practice-score').textContent).toBe('25');
    expect(screen.getByText('x3')).toBeTruthy();
  });
});
