import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AdventureReportCard from './AdventureReportCard';
import type { AdventureReport } from '@/lib/adventure-report';

function report(over: Partial<AdventureReport> = {}): AdventureReport {
  return {
    layers: [
      {
        index: 1,
        id: 'pinyin',
        title: '拼音码头',
        cleared: 3,
        total: 5,
        stars: 7,
        unlocked: true,
        rewardTitle: '拼音勋章',
        rewardEmoji: '🎖️',
        claimed: true,
        remaining: 0,
      },
      {
        index: 2,
        id: 'words',
        title: '字词集市',
        cleared: 0,
        total: 5,
        stars: 0,
        unlocked: false,
        rewardTitle: '字词卷轴',
        rewardEmoji: '📜',
        claimed: false,
        remaining: 3,
      },
    ],
    cleared: 3,
    total: 32,
    stars: 7,
    maxStars: 96,
    prosperity: 10,
    claimedRewards: 1,
    totalRewards: 5,
    claimableRewards: 0,
    nextTitle: '汉字招牌铺',
    ...over,
  };
}

afterEach(() => cleanup());

describe('AdventureReportCard', () => {
  it('三个大数字分别是通关数、星星、层奖励，并显示繁荣度与下一关', () => {
    render(<AdventureReportCard report={report()} />);
    expect(screen.getByTestId('adv-cleared').textContent).toBe('3');
    expect(screen.getByTestId('adv-stars').textContent).toBe('7');
    expect(screen.getByTestId('adv-rewards').textContent).toBe('1/5');
    const card = screen.getByTestId('adventure-report');
    expect(card.textContent).toContain('城堡繁荣度');
    expect(card.textContent).toContain('下一个：汉字招牌铺');
  });

  it('每区一行：锁着的区带锁，已领的写「已领」，没达标的写还差几关', () => {
    render(<AdventureReportCard report={report()} />);
    const first = screen.getByTestId('adv-layer-1');
    expect(first.dataset.unlocked).toBe('1');
    expect(first.dataset.claimed).toBe('1');
    expect(within(first).getByText(/已领/)).toBeTruthy();

    const second = screen.getByTestId('adv-layer-2');
    expect(second.dataset.unlocked).toBe('0');
    expect(second.dataset.claimed).toBe('0');
    expect(second.textContent).toContain('🔒');
    expect(second.textContent).toContain('再通关 3 关');
  });

  it('全部通关时显示庆祝语而不是「下一个」', () => {
    render(
      <AdventureReportCard report={report({ cleared: 32, nextTitle: null, claimableRewards: 0 })} />
    );
    expect(screen.getByTestId('adventure-report').textContent).toContain('全部通关');
  });
});
