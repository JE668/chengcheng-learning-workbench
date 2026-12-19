import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PinyinQuestApp from './PinyinQuestApp';
import { PAPERS } from '@/lib/pinyin-quest/data';
import { recordRun, resetProgress } from '@/lib/pinyin-quest/storage';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

vi.mock('@/lib/speak', () => ({
  speakPinyin: vi.fn(),
  speakZh: vi.fn(),
  speakEn: vi.fn(),
  playTts: vi.fn(),
  playTtsEnd: vi.fn(),
}));

function seedRun(mode: 'ear' | 'spell' | 'boss', paperId = PAPERS[0].id, stars: 0 | 1 | 2 | 3 = 1) {
  recordRun({ date: '2026-12-19', paperId, mode, score: 20, stars, correct: 4, total: 4 });
}

describe('拼音闯关首页（闯关机制）', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgress();
  });

  it('空台账：五关地图在，只有第一关开着，擂台锁着', () => {
    render(<PinyinQuestApp />);
    expect(screen.getByText(/拼音闯关 · 五关大冒险/)).toBeInTheDocument();
    expect(screen.getByTestId('quest-cleared').textContent).toContain('已通关 0/5 关');
    expect(screen.getByTestId('quest-stars').textContent).toBe('0');
    for (const paper of PAPERS) {
      expect(screen.getAllByText(new RegExp(paper.title)).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('quest-level-1')).toHaveAttribute('data-unlocked', '1');
    expect(screen.getByTestId('quest-level-2')).toHaveAttribute('data-unlocked', '0');
    expect(screen.getByTestId('quest-gate-1-boss')).toBeDisabled();
    expect(screen.getByTestId('quest-next')).toBeInTheDocument();
  });

  it('点第一关听辨就进听辨关（不用先找「今天的任务」）', async () => {
    const user = userEvent.setup();
    render(<PinyinQuestApp />);
    await user.click(screen.getByRole('button', { name: '第 1 关 听辨' }));
    expect(screen.getByText(/双胞胎耳力/)).toBeInTheDocument();
    expect(screen.getByText(/听一听，点出你听到的那个音/)).toBeInTheDocument();
  });

  it('听辨关里点一张卡就立即判对错', async () => {
    const user = userEvent.setup();
    render(<PinyinQuestApp />);
    await user.click(screen.getByRole('button', { name: '第 1 关 听辨' }));
    // 两张候选卡没有 aria-label，靠「短文本」把它们从返回/重听按钮里挑出来
    const cards = screen
      .getAllByRole('button')
      .filter((b) => !b.getAttribute('aria-label') && (b.textContent ?? '').trim().length <= 3);
    expect(cards.length).toBe(2);
    await user.click(cards[0]);
    expect(screen.getByText(/答对啦|差一点/)).toBeInTheDocument();
  });

  it('第一关三门各一星 → 过关并解锁第二关，星星计入总数', () => {
    seedRun('ear');
    seedRun('spell');
    seedRun('boss');
    render(<PinyinQuestApp />);
    expect(screen.getByTestId('quest-level-1')).toHaveAttribute('data-cleared', '1');
    expect(screen.getByTestId('quest-level-1')).toHaveAttribute('data-stars', '3');
    expect(screen.getByTestId('quest-level-2')).toHaveAttribute('data-unlocked', '1');
    expect(screen.getByTestId('quest-cleared').textContent).toContain('已通关 1/5 关');
    expect(screen.getByTestId('quest-stars').textContent).toBe('3');
    expect(screen.getByTestId('quest-next').textContent).toContain('第 2 关');
  });

  it('只过了听辨与拼词，擂台才开门、整卷模拟跟着可点', () => {
    seedRun('ear', PAPERS[0].id, 2);
    seedRun('spell', PAPERS[0].id, 2);
    render(<PinyinQuestApp />);
    expect(screen.getByTestId('quest-gate-1-boss')).not.toBeDisabled();
    expect(screen.getByTestId('quest-mock-1')).not.toBeDisabled();
    expect(screen.getByTestId('quest-level-1')).toHaveAttribute('data-cleared', '0');
  });

  it('答完一整关会跳到结算页，而不是停在答题界面', async () => {
    vi.useFakeTimers();
    try {
      render(<PinyinQuestApp />);
      fireEvent.click(screen.getByRole('button', { name: '第 1 关 听辨' }));
      for (let i = 0; i < 20; i += 1) {
        const tiles = document.querySelectorAll<HTMLButtonElement>('.grid.grid-cols-2 > button');
        if (tiles.length > 0 && !tiles[0].disabled) fireEvent.click(tiles[0]);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1400);
        });
      }
      expect(screen.getByTestId('quest-result')).toBeInTheDocument();
      expect(screen.getByText(/答对 \d+\/20 题/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
