import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
  sfxClick: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));

import AntonymBridge from '@/components/games/AntonymBridge';
import {
  BRIDGE_BASE_SCORE,
  BRIDGE_LEVELS,
  BRIDGE_PERFECT_BONUS,
  BRIDGE_STREAK_BONUS,
  BRIDGE_WIN_PLANK_BONUS,
  buildBridgeRun,
  type BridgeRound,
} from '@/lib/game-rules/antonym-bridge';

const SEED = 777;
const LV = 1;
const cfg = BRIDGE_LEVELS[LV - 1];
const rounds = buildBridgeRun(SEED, LV);

const q = (id: string) => document.querySelector('[data-testid=' + id + ']') as HTMLElement | null;

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 与服务端 judgeAnswer 同口径：连对累加 base + bonus*streak，答错清零。 */
function simScore(seq: boolean[]): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    if (ok) {
      score += BRIDGE_BASE_SCORE + BRIDGE_STREAK_BONUS * streak;
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return score;
}

/** 把桥板的矩形设成一块可命中的区域（jsdom 默认全是 0） */
function stubPlankRect() {
  const plank = q('plank')!;
  plank.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

/** 按住木牌拖到桥板上：pointerdown → pointerup（落点在矩形内） */
function dragTile(idx: number) {
  const tile = q('tile-' + idx)!;
  fireEvent.pointerDown(tile, { clientX: 50, clientY: 50 });
  fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
}

/** 只是点一下木牌（按下就在原地松手，落点不在桥板上） */
function tapTile(idx: number) {
  const tile = q('tile-' + idx)!;
  fireEvent.pointerDown(tile, { clientX: 5, clientY: 300 });
  fireEvent.pointerUp(window, { clientX: 5, clientY: 300 });
}

function answerIndex(round: BridgeRound): number {
  return round.options.indexOf(round.pair.right);
}

function wrongIndex(round: BridgeRound): number {
  return round.options.findIndex((w) => w !== round.pair.right);
}

describe('AntonymBridge 反义词搭桥', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/games/antonym-bridge?seed=' + SEED);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('开局摆好左岸木牌、空桥板与整台木料', () => {
    render(<AntonymBridge onFinish={vi.fn()} level={LV} />);
    stubPlankRect();

    expect(q('plank-count')!.dataset.count).toBe(String(cfg.planks));
    expect(q('bridge-count')!.dataset.count).toBe('0');
    expect(q('plank')!.dataset.filled).toBe('0');
    expect(q('plank')!.textContent).toContain('放这里');
    expect(document.querySelectorAll('[data-testid^="tile-"]').length).toBe(
      rounds[0].options.length
    );
    expect(q('bridge-prompt')!.textContent).toContain('反义词');
    expect(q('bridge-tip')!.textContent).toContain('按住木牌');
  });

  it('把反义词拖到桥板上，桥接通并进下一座', () => {
    render(<AntonymBridge onFinish={vi.fn()} level={LV} />);
    stubPlankRect();

    const idx = answerIndex(rounds[0]);
    dragTile(idx);

    expect(q('plank')!.dataset.filled).toBe('1');
    expect(q('plank')!.textContent).toContain(rounds[0].pair.right);
    expect(q('tile-' + idx)!.dataset.used).toBe('1');
    const expectScore = simScore([true]) + BRIDGE_PERFECT_BONUS;
    expect(q('bridge-score')!.textContent).toContain(String(expectScore));
    expect(q('bridge-tip')!.textContent).toContain('接通');

    advance(900);
    advance(50);
    expect(q('bridge-count')!.dataset.count).toBe('1');
    expect(q('plank')!.dataset.filled).toBe('0');
  });

  it('不方便拖时，先点木牌再点桥板也能放上去', () => {
    render(<AntonymBridge onFinish={vi.fn()} level={LV} />);
    stubPlankRect();

    const idx = answerIndex(rounds[0]);
    tapTile(idx);
    expect(q('tile-' + idx)!.dataset.selected).toBe('1');
    expect(q('bridge-tip')!.textContent).toContain('没放到桥板上');

    fireEvent.click(q('plank')!);
    expect(q('plank')!.dataset.filled).toBe('1');
  });

  it('拖错了桥板裂一道缝，木料少一块、木牌还在台上', () => {
    render(<AntonymBridge onFinish={vi.fn()} level={LV} />);
    stubPlankRect();

    const idx = wrongIndex(rounds[0]);
    dragTile(idx);

    expect(q('plank-count')!.dataset.count).toBe(String(cfg.planks - 1));
    expect(q('plank')!.dataset.filled).toBe('0');
    expect(q('tile-' + idx)!.dataset.used).toBe('0');
    expect(q('bridge-tip')!.textContent).toContain('裂了一道缝');
    expect(q('bridge-score')!.textContent).toContain('0');
  });

  it('所有桥都接通：结算一次，分数含完美奖励与剩料奖励', () => {
    const onFinish = vi.fn();
    render(<AntonymBridge onFinish={onFinish} level={LV} />);
    stubPlankRect();

    for (let r = 0; r < rounds.length; r += 1) {
      dragTile(answerIndex(rounds[r]));
      advance(950);
    }
    advance(1000);

    expect(q('bridge-result')!.textContent).toContain('都接通了');
    expect(onFinish).toHaveBeenCalledTimes(1);
    const expectScore =
      simScore(rounds.map(() => true)) +
      rounds.length * BRIDGE_PERFECT_BONUS +
      cfg.planks * BRIDGE_WIN_PLANK_BONUS;
    expect(onFinish.mock.calls[0][0]).toBe(expectScore);
  });

  it('木料耗光就收工，只结算一次', () => {
    const onFinish = vi.fn();
    render(<AntonymBridge onFinish={onFinish} level={LV} />);
    stubPlankRect();

    const idx = wrongIndex(rounds[0]);
    for (let i = 0; i < cfg.planks; i += 1) {
      dragTile(idx);
      advance(50);
    }
    advance(1000);
    advance(1000);

    expect(q('bridge-result')!.textContent).toContain('木料用完');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toBe(0);
  });
});
