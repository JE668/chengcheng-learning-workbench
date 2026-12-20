import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptureMoment, type CapturePayload } from './CaptureMoment';
import { captureSequence } from '@/lib/story-capture-game';

const mocks = vi.hoisted(() => ({
  speakZh: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxPad: vi.fn(),
  sfxWrong: vi.fn(),
}));
vi.mock('@/lib/speak', () => ({ speakZh: mocks.speakZh }));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: mocks.sfxCorrect,
  sfxPad: mocks.sfxPad,
  sfxWrong: mocks.sfxWrong,
}));

const DATA: CapturePayload = {
  name: '糖糖萌可',
  img: '/moko/sweetie.png',
  emoji: '🍬',
  line: '甜甜蜜蜜，一起加油！',
  chapterId: 'capture-test-1',
  missed: 2,
  tag: '表内乘法',
};

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
function pad(i: number) {
  return screen.getByTestId('capture-pad-' + i);
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(mocks).forEach((m) => m.mockClear());
});
afterEach(() => {
  vi.useRealTimers();
});

describe('CaptureMoment · 星光收服小游戏', () => {
  it('先看 3 颗星光依次亮起（期间不能点），再照顺序点对 → 一次点亮 3 星 → 进入聚光仪式并显示复习卡', () => {
    const onClose = vi.fn();
    const seq = captureSequence(DATA.chapterId!);
    render(<CaptureMoment data={DATA} onClose={onClose} />);
    const root = screen.getByTestId('capture-game');
    expect(root).toHaveAttribute('data-stage', 'intro');
    expect(screen.queryByTestId('capture-pad-0')).toBeNull();

    fireEvent.click(screen.getByTestId('capture-start'));
    expect(root).toHaveAttribute('data-stage', 'game');
    expect(screen.getAllByRole('button', { name: /星光/ })).toHaveLength(4);
    for (let i = 0; i < 4; i++) expect(pad(i)).toBeDisabled();

    // 播放序列：每拍 650ms，第 3 拍结束在 380+2*650+400；解禁在 420+3*650 = 2370
    advance(380 + 650 * 2 + 20);
    expect(mocks.sfxPad.mock.calls.map((c) => c[0])).toEqual(seq);
    advance(420 + 650 * 3 - (380 + 650 * 2 + 20));
    for (let i = 0; i < 4; i++) expect(pad(i)).not.toBeDisabled();

    fireEvent.click(pad(seq[0]));
    expect(screen.getByTestId('capture-progress')).toHaveTextContent('1/3');
    fireEvent.click(pad(seq[1]));
    fireEvent.click(pad(seq[2]));
    expect(root).toHaveAttribute('data-stage', 'won');
    expect(screen.getByTestId('capture-won')).toBeInTheDocument();
    expect(screen.getByTestId('capture-stars')).toHaveAttribute('data-stars', '3');
    expect(screen.getByTestId('capture-stars').textContent).toContain('★★★');
    expect(mocks.sfxCorrect).toHaveBeenCalledTimes(1);

    // 1.3s 后进入聚光仪式，再走完 0..4 的相位
    advance(1300);
    expect(root).toHaveAttribute('data-stage', 'ceremony');
    expect(screen.queryByTestId('capture-pad-0')).toBeNull();
    advance(350 + 650 * 2 + 900 + 50);
    expect(screen.getByText('✨ 糖糖萌可')).toBeInTheDocument();
    expect(mocks.speakZh).toHaveBeenCalledTimes(1);
    expect(mocks.speakZh).toHaveBeenCalledWith(DATA.line, 0.9);
    const recap = screen.getByTestId('capture-recap');
    expect(recap).toHaveAttribute('data-missed', '2');
    expect(recap).toHaveAttribute('data-tag', '表内乘法');
    expect(recap.textContent).toContain('试了 2 次');
    expect(recap.textContent).toContain('表内乘法');
    expect(screen.getByTestId('capture-bond-note').textContent).toContain('糖糖萌可');
    expect(screen.getByTestId('capture-castle')).toHaveAttribute('href', '/castle');
    fireEvent.click(screen.getByTestId('capture-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('点错不扣东西、不结束：进度归零并自动重播；试错 1 次后收服是 2 星，没答错过就不显示复习卡', () => {
    const data: CapturePayload = {
      name: '星星萌可',
      img: '/moko/star.png',
      emoji: '⭐',
      chapterId: 'capture-test-2',
    };
    const seq = captureSequence(data.chapterId!);
    render(<CaptureMoment data={data} onClose={() => {}} />);
    fireEvent.click(screen.getByTestId('capture-start'));
    advance(2500);

    const wrongPad = (seq[0] + 1) % 4;
    fireEvent.click(screen.getByTestId('capture-pad-' + wrongPad));
    expect(mocks.sfxWrong).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('capture-game')).toHaveAttribute('data-stage', 'game');
    expect(screen.getByTestId('capture-progress').textContent).toContain('0/3');
    expect(screen.getByTestId('capture-hint').textContent).toContain('再看一遍');

    // 重播开始后，按钮再次锁住；播完才能点
    advance(800);
    expect(pad(seq[0])).toBeDisabled();
    expect(screen.getByTestId('capture-hint').textContent).toContain('顺序差了一点点');
    advance(2500);
    expect(pad(seq[0])).not.toBeDisabled();
    expect(screen.getByTestId('capture-hint').textContent).toContain('轮到你了');

    seq.forEach((p) => fireEvent.click(pad(p)));
    expect(screen.getByTestId('capture-game')).toHaveAttribute('data-stage', 'won');
    expect(screen.getByTestId('capture-stars')).toHaveAttribute('data-stars', '2');

    advance(1300);
    advance(350 + 650 * 2 + 900 + 50);
    expect(screen.queryByTestId('capture-recap')).toBeNull();
    expect(screen.getByTestId('capture-stars')).toHaveAttribute('data-stars', '2');
    expect(mocks.speakZh).not.toHaveBeenCalled();
  });
});
