import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { QuestMachine } from './QuestMachine';
import { machineFor, seedOf, spellBlocks, toneOf, wrongIndexOf } from './machine-meta';

vi.mock('@/lib/sfx', () => ({
  sfxClick: vi.fn(),
  sfxCorrect: vi.fn(),
  sfxStar: vi.fn(),
  sfxWrong: vi.fn(),
  sfxComplete: vi.fn(),
}));

afterEach(cleanup);

const numeric: PracticeQuestion = {
  id: 'm-1',
  kind: 'math',
  subject: '数学',
  prompt: '4 + 3 = ?',
  options: ['3', '7', '11', '15'],
  answer: 1,
  explain: '4 + 3 = 7',
};

const compare: PracticeQuestion = {
  id: 'cmp-3-5',
  kind: 'math',
  subject: '数学',
  prompt: '3 __ 5（填 > < 或 =）',
  options: ['<', '>', '='],
  answer: 0,
  explain: '3 < 5',
};

const pinyin: PracticeQuestion = {
  id: 'py-1',
  kind: 'pinyin',
  subject: '语文',
  prompt: '听一听，选出正确的音节',
  han: '马',
  audioText: '马',
  options: ['mā', 'má', 'mǎ', 'mà'],
  answer: 2,
  explain: '马读三声',
};

const english: PracticeQuestion = {
  id: 'e-1',
  kind: 'english',
  subject: '英语',
  prompt: '这是什么？',
  word: 'cat',
  cn: '猫',
  emoji: '🐱',
  options: ['dog', 'cat', 'cup'],
  answer: 1,
  explain: 'cat 是猫',
};

const hanzi: PracticeQuestion = {
  id: 'cq-1',
  kind: 'chinese-quiz',
  subject: '语文',
  prompt: '哪个字是「日」？',
  han: '日',
  options: ['日', '目', '白', '田'],
  answer: 0,
  explain: '日是太阳',
};

function renderMachine(question: PracticeQuestion, selectedIndex?: number) {
  const onChoose = vi.fn();
  render(
    <QuestMachine
      question={question}
      selectedIndex={selectedIndex}
      praise={null}
      onChoose={onChoose}
    />
  );
  return { onChoose };
}

describe('机关派发', () => {
  it('按题型派到不同机关', () => {
    expect(machineFor(numeric)).toBe('dial');
    expect(machineFor(compare)).toBe('scale');
    expect(machineFor(pinyin)).toBe('tone');
    expect(machineFor(english)).toBe('spell');
    expect(machineFor(hanzi)).toBe('grab');
  });

  it('四个声调不全的拼音题退回抓萌可，避免音高轨道无从对应', () => {
    const odd: PracticeQuestion = { ...pinyin, options: ['mǎ', 'mà', 'mā', 'mǎ'] };
    expect(machineFor(odd)).toBe('grab');
  });
});

describe('拨号盘', () => {
  it('刻度按数值排序，初始指针在中间，确认后交出对应选项下标', () => {
    const { onChoose } = renderMachine(numeric);
    expect(screen.getByTestId('dial-value').textContent).toBe('7');
    fireEvent.click(screen.getByTestId('dial-confirm'));
    expect(onChoose).toHaveBeenCalledWith(1);
  });

  it('右拨一格数值变大，再确认交出新的下标', () => {
    const { onChoose } = renderMachine(numeric);
    fireEvent.click(screen.getByTestId('dial-next'));
    expect(screen.getByTestId('dial-value').textContent).toBe('11');
    fireEvent.click(screen.getByTestId('dial-confirm'));
    expect(onChoose).toHaveBeenCalledWith(2);
  });

  it('答对后机关锁死，确认不再提交', () => {
    const { onChoose } = renderMachine(numeric, 1);
    expect(screen.getByTestId('machine-ok')).toBeTruthy();
    fireEvent.click(screen.getByTestId('dial-confirm'));
    expect(onChoose).not.toHaveBeenCalled();
  });
});

describe('天平砝码', () => {
  it('点砝码就把符号交给状态机', () => {
    const { onChoose } = renderMachine(compare);
    fireEvent.click(screen.getByTestId('scale-weight-0'));
    expect(onChoose).toHaveBeenCalledWith(0);
  });
});

describe('声调轨道', () => {
  it('没选轨道时不能播放', () => {
    renderMachine(pinyin);
    expect((screen.getByTestId('tone-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('把音符送到三声轨道，交出三声那个选项的下标', () => {
    const { onChoose } = renderMachine(pinyin);
    fireEvent.click(screen.getByTestId('tone-track-3'));
    fireEvent.click(screen.getByTestId('tone-confirm'));
    expect(onChoose).toHaveBeenCalledWith(2);
    expect(toneOf('mǎ')).toBe(3);
  });
});

describe('字母积木', () => {
  it('按顺序拼出单词，交出正确选项', () => {
    const { onChoose } = renderMachine(english);
    const blocks = spellBlocks('cat', seedOf(english.id));
    const used = new Set<number>();
    for (const letter of 'cat') {
      const index = blocks.findIndex((b, i) => b === letter && !used.has(i));
      used.add(index);
      fireEvent.click(screen.getByTestId('spell-block-' + index));
    }
    expect(onChoose).toHaveBeenCalledWith(1);
  });

  it('拼成别的词，交给一个错误选项', () => {
    const { onChoose } = renderMachine(english);
    const blocks = spellBlocks('cat', seedOf(english.id));
    fireEvent.click(screen.getByTestId('spell-block-0'));
    fireEvent.click(screen.getByTestId('spell-block-1'));
    fireEvent.click(screen.getByTestId('spell-block-2'));
    const spelled = [blocks[0], blocks[1], blocks[2]].join('');
    expect(onChoose).toHaveBeenCalledWith(wrongIndexOf(english, spelled));
  });
});

describe('抓萌可', () => {
  it('点中举着某块牌子的萌可就把下标交出去', () => {
    const { onChoose } = renderMachine(hanzi);
    fireEvent.click(screen.getByTestId('grab-moko-3'));
    expect(onChoose).toHaveBeenCalledWith(3);
  });
});

describe('降级成按钮选择', () => {
  it('打开降级后回到四宫格按钮，仍能把下标交给状态机', () => {
    const { onChoose } = renderMachine(numeric);
    fireEvent.click(screen.getByTestId('machine-fallback'));
    const btn = screen.getByRole('button', { name: '11' });
    expect(btn.className).toContain('border-[#f0dcc8]');
    fireEvent.click(btn);
    expect(onChoose).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByTestId('machine-back'));
    expect(screen.getByTestId('machine-dial')).toBeTruthy();
  });
});
