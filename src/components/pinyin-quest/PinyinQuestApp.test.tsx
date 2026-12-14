import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PinyinQuestApp from './PinyinQuestApp';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
}));

vi.mock('@/lib/speak', () => ({
  speakPinyin: vi.fn(),
  speakZh: vi.fn(),
}));

describe('拼音闯关首页', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('展示一周集训、今日任务与五份练习卷', () => {
    render(<PinyinQuestApp today="2026-12-14" />);
    expect(screen.getByText(/拼音闯关 · 一周集训/)).toBeInTheDocument();
    expect(screen.getByText(/今天的任务 · 周一/)).toBeInTheDocument();
    expect(screen.getAllByText(/练习卷一/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/练习卷五/).length).toBeGreaterThan(0);
  });

  it('点「开始练习」进入三段式，第一段是听辨', async () => {
    const user = userEvent.setup();
    render(<PinyinQuestApp today="2026-12-14" />);
    await user.click(screen.getByRole('button', { name: '开始练习' }));
    expect(screen.getByText(/双胞胎耳力/)).toBeInTheDocument();
    expect(screen.getByText(/听一听，点出你听到的那个音/)).toBeInTheDocument();
  });

  it('听辨关里点一张卡就立即判对错', async () => {
    const user = userEvent.setup();
    render(<PinyinQuestApp today="2026-12-14" />);
    await user.click(screen.getByRole('button', { name: '开始练习' }));
    const cards = screen
      .getAllByRole('button')
      .filter((b) => /^[bdpqmnfhgklzcsjxywü]+$/i.test((b.textContent ?? '').trim()));
    expect(cards.length).toBe(2);
    await user.click(cards[0]);
    expect(screen.getByText(/答对啦|差一点/)).toBeInTheDocument();
  });
});
