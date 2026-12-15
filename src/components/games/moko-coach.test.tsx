import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen, waitFor } from '@testing-library/react';

vi.mock('next/image', () => ({
  default: (p: Record<string, unknown>) => React.createElement('img', p),
}));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxStar: vi.fn(),
}));

import MokoCoach from '@/components/games/MokoCoach';
import { useGaRun } from '@/lib/ga-hook';
import { mokoBondKey } from '@/lib/moko-bond';

/** 最小宿主：把 useGaRun 的能量/祝福与 MokoCoach 的真实订阅串起来。 */
function Harness() {
  const run = useGaRun({
    gameId: 'demo',
    maxBattery: 50,
    regen: 0.5,
    base: 10,
    bonusPerStreak: 5,
    onFinish: () => {},
  });
  return (
    <div>
      <MokoCoach gameId="demo" mokoKey="courageping" />
      <span data-testid="battery">{run.battery}</span>
      <span data-testid="charge">{run.charge}</span>
      <button onClick={() => run.answer(true)}>ok</button>
      <button onClick={() => run.answer(false)}>bad</button>
      <button onClick={() => run.bless()}>bless</button>
    </div>
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe('MokoCoach 萌可教练', () => {
  it('首帧显示镇守萌可的自我介绍与默契 Lv.1', () => {
    render(<Harness />);
    expect(screen.getByTestId('moko-coach')).toBeTruthy();
    expect(screen.getByText('正正萌可')).toBeTruthy();
    expect(screen.getByTestId('moko-bond').textContent).toContain('默契 Lv.1 · 初识伙伴');
    expect(screen.getByTestId('moko-coach-line').textContent).toContain('正正萌可');
  });

  it('答对后萌可立刻换一句夸奖，能量 +1', () => {
    render(<Harness />);
    const before = screen.getByTestId('moko-coach-line').textContent;
    fireEvent.click(screen.getByText('ok'));
    expect(screen.getByTestId('charge').textContent).toBe('1');
    expect(screen.getByTestId('moko-coach-line').textContent).not.toBe(before);
  });

  it('答错后换成鼓励台词（不出现「答对」）', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('bad'));
    const line = screen.getByTestId('moko-coach-line').textContent || '';
    expect(line).toMatch(/没关系|差一点点|这题先记下/);
    expect(screen.getByTestId('charge').textContent).toBe('0');
  });

  it('攒满 3 格能量出现祝福按钮，点击后回电 2 点并清空能量', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('ok'));
    expect(screen.queryByTestId('moko-bless')).toBeNull();
    fireEvent.click(screen.getByText('bad'));
    fireEvent.click(screen.getByText('ok'));
    expect(screen.getByTestId('charge').textContent).toBe('3');
    expect(screen.getByTestId('battery').textContent).toBe('47.5');
    const bless = screen.getByTestId('moko-bless');
    expect(bless.textContent).toContain('+2');
    fireEvent.click(bless);
    expect(screen.getByTestId('charge').textContent).toBe('0');
    expect(screen.getByTestId('battery').textContent).toBe('49.5');
    expect(screen.queryByTestId('moko-bless')).toBeNull();
    expect(screen.getByTestId('moko-coach-line').textContent).toContain('正正萌可');
    // 能量不足时再点 bless 不生效
    fireEvent.click(screen.getByText('bless'));
    expect(screen.getByTestId('battery').textContent).toBe('49.5');
  });

  it('挂载后从 localStorage 读出既有默契等级', async () => {
    localStorage.setItem(mokoBondKey('courageping'), JSON.stringify({ xp: 150, plays: 2 }));
    render(<Harness />);
    await waitFor(() => {
      expect(screen.getByTestId('moko-bond').textContent).toContain('默契 Lv.2 · 默契搭档');
    });
  });

  it('连对 3 题触发连击台词', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('ok'));
    const line = screen.getByTestId('moko-coach-line').textContent || '';
    expect(line).toMatch(/连对 3 题|3 连击/);
  });
});
