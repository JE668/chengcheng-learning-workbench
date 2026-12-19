import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { TalkContentPanel } from '@/components/study/TalkContentPanel';
import type { TalkKeywordGroup } from '@/lib/speech-content';

const GROUPS: TalkKeywordGroup[] = [
  { question: '谁在放风筝？', words: ['小男孩', '孩子'] },
  { question: '他在哪里？', words: ['公园', '草地'] },
  { question: '他在做什么？', words: ['放风筝', '风筝'] },
];

afterEach(cleanup);

describe('说得对不对卡片', () => {
  it('没有文本时只给提示，不显示星级', () => {
    const { getByTestId, queryByTestId } = render(
      <TalkContentPanel text="" groups={GROUPS} fromSpeech={false} />
    );
    expect(getByTestId('talk-content-hint')).toBeTruthy();
    expect(queryByTestId('talk-content-stars')).toBeNull();
    expect(getByTestId('talk-clauses').textContent).toBe('说了 0 句');
  });

  it('三个问题都说到就三颗星，每行带命中标记', () => {
    const { getByTestId } = render(
      <TalkContentPanel text="小男孩在公园，正在放风筝。" groups={GROUPS} fromSpeech />
    );
    expect(getByTestId('talk-content-stars').dataset.stars).toBe('3');
    expect(getByTestId('talk-content-verdict').textContent).toBe('三句都说到了！');
    [0, 1, 2].forEach((i) => expect(getByTestId('talk-hit-' + i).dataset.hit).toBe('1'));
    expect(getByTestId('talk-heard').textContent).toContain('我听到的是');
  });

  it('手记文字同样能分析，并标明「记下来的话」', () => {
    const { getByTestId } = render(
      <TalkContentPanel text="小男孩在草地玩。" groups={GROUPS} fromSpeech={false} />
    );
    expect(getByTestId('talk-content-stars').dataset.stars).toBe('2');
    expect(getByTestId('talk-hit-2').dataset.hit).toBe('0');
    expect(getByTestId('talk-heard').textContent).toContain('记下来的话');
  });

  it('识别进行中显示「正在听…」', () => {
    const { getByTestId } = render(
      <TalkContentPanel text="" groups={GROUPS} fromSpeech checking />
    );
    expect(getByTestId('talk-clauses').textContent).toBe('正在听…');
  });
});
