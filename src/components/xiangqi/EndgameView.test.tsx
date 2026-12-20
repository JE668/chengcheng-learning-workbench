import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Endgame } from '@/lib/xiangqi/endgames';
import EndgameView from './EndgameView';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

const R = '.........';

// 帅在五路封住中路，车下去就是杀：一步就能赢的测试局面
const MATE_IN_ONE: Endgame = {
  id: 'test-mate-one',
  title: '一步杀测试',
  tag: '测试',
  desc: '车贴着将的那一路下去。',
  board: [R, R, '...k.....', R, R, R, R, R, R, 'R...K....'],
  goal: 8,
  enemy: '我躲给你看。',
  hint: '帅封中路，车下去。',
};

describe('残局对战', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('开局：棋盘、步数、上限、萌可台词都在，还没走', () => {
    render(<EndgameView endgame={MATE_IN_ONE} onWin={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByTestId('xq-endgame')).toBeInTheDocument();
    expect(screen.getByTestId('xq-eg-moves')).toHaveAttribute('data-moves', '0');
    expect(screen.getByTestId('xq-eg-goal').textContent).toContain('8');
    expect(screen.getByTestId('xq-eg-say').textContent).toContain('我躲给你看');
    expect(screen.getByTestId('xq-cell-9-0')).toHaveAttribute('data-piece', 'redR');
  });

  it('车下去就将死，赢下这局并回调 onWin(true)', async () => {
    const user = userEvent.setup();
    const onWin = vi.fn();
    const onBack = vi.fn();
    render(<EndgameView endgame={MATE_IN_ONE} onWin={onWin} onBack={onBack} />);
    await user.click(screen.getByTestId('xq-cell-9-0'));
    await user.click(screen.getByTestId('xq-cell-9-3'));
    expect(screen.getByTestId('xq-eg-win').textContent).toContain('将死');
    expect(screen.getByTestId('xq-eg-moves')).toHaveAttribute('data-moves', '1');
    // 赢的当下就记账，不等按钮：从返回箭头离开也不会漏
    expect(onWin).toHaveBeenCalledWith(true);
    await user.click(screen.getByTestId('xq-eg-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('点黑子或者走不动的点都会提醒，盘面不动', async () => {
    const user = userEvent.setup();
    render(<EndgameView endgame={MATE_IN_ONE} onWin={vi.fn()} onBack={vi.fn()} />);
    await user.click(screen.getByTestId('xq-cell-2-3'));
    expect(screen.getByTestId('xq-eg-tip').textContent).toContain('红子');
    await user.click(screen.getByTestId('xq-cell-9-0'));
    await user.click(screen.getByTestId('xq-cell-5-5'));
    expect(screen.getByTestId('xq-eg-tip').textContent).toContain('这步走不了');
    expect(screen.getByTestId('xq-cell-9-0')).toHaveAttribute('data-piece', 'redR');
    expect(screen.getByTestId('xq-eg-moves')).toHaveAttribute('data-moves', '0');
  });

  it('点提示会给思路并点亮一枚子，赢下来只算学会不算亲手', async () => {
    const user = userEvent.setup();
    const onWin = vi.fn();
    render(<EndgameView endgame={MATE_IN_ONE} onWin={onWin} onBack={vi.fn()} />);
    await user.click(screen.getByTestId('xq-eg-hint'));
    expect(screen.getByTestId('xq-eg-tip').textContent).toContain('帅封中路');
    expect(screen.getByTestId('xq-cell-9-0')).toHaveAttribute('data-selected', 'true');
    await user.click(screen.getByTestId('xq-cell-9-3'));
    expect(screen.getByTestId('xq-eg-win').textContent).toContain('点过提示');
    expect(onWin).toHaveBeenCalledWith(false);
  });

  it('步数用完后判负，重来能复原', async () => {
    const user = userEvent.setup();
    const tight: Endgame = { ...MATE_IN_ONE, id: 'test-tight', goal: 1 };
    render(<EndgameView endgame={tight} onWin={vi.fn()} onBack={vi.fn()} />);
    // 车横着挪一步，没将死：用完唯一的一步
    await user.click(screen.getByTestId('xq-cell-9-0'));
    await user.click(screen.getByTestId('xq-cell-8-0'));
    expect(screen.getByTestId('xq-eg-lose').textContent).toContain('步数用完');
    await user.click(screen.getByTestId('xq-eg-restart'));
    expect(screen.queryByTestId('xq-eg-lose')).toBeNull();
    expect(screen.getByTestId('xq-eg-moves')).toHaveAttribute('data-moves', '0');
    expect(screen.getByTestId('xq-cell-9-0')).toHaveAttribute('data-piece', 'redR');
  });

  it('赢下后能点「下一关」继续', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(<EndgameView endgame={MATE_IN_ONE} onWin={vi.fn()} onBack={vi.fn()} onNext={onNext} />);
    await user.click(screen.getByTestId('xq-cell-9-0'));
    await user.click(screen.getByTestId('xq-cell-9-3'));
    await user.click(screen.getByTestId('xq-eg-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
