import { describe, it, expect } from 'vitest';
import {
  contentVerdict,
  countClauses,
  normalizeSpeech,
  scoreTalkContent,
  type TalkKeywordGroup,
} from '@/lib/speech-content';

const GROUPS: TalkKeywordGroup[] = [
  { question: '谁在放风筝？', words: ['小男孩', '小朋友', '孩子'] },
  { question: '他在哪里？', words: ['公园', '草地'] },
  { question: '他在做什么？', words: ['放风筝', '风筝'] },
];

describe('说话内容：说得对不对', () => {
  it('去标点空格：识别结果常带全角标点与空格', () => {
    expect(normalizeSpeech(' 小男孩 ，在公园 放风筝。 ')).toBe('小男孩在公园放风筝');
  });

  it('按句读切句：逗号也算一次停顿', () => {
    expect(countClauses('小男孩在公园，放风筝。')).toBe(2);
    expect(countClauses('小男孩在公园放风筝')).toBe(1);
  });

  it('三个问题都说到 + 两句 → 3 星', () => {
    const r = scoreTalkContent('小男孩在公园，正在放风筝。', GROUPS);
    expect(r.hits).toEqual([true, true, true]);
    expect(r.clauses).toBe(2);
    expect(r.stars).toBe(3);
    expect(contentVerdict(r)).toBe('三句都说到了！');
    expect(r.tips[0]).toContain('三个问题都说到');
  });

  it('都说到但只有一句 → 2 星，并提示连成两句', () => {
    const r = scoreTalkContent('小男孩在公园放风筝', GROUPS);
    expect(r.stars).toBe(2);
    expect(r.tips[0]).toContain('连成两句');
  });

  it('两组命中 → 2 星，提示还差哪个问题', () => {
    const r = scoreTalkContent('小男孩在公园玩。', GROUPS);
    expect(r.hits).toEqual([true, true, false]);
    expect(r.stars).toBe(2);
    expect(r.tips.some((t) => t.includes('他在做什么？'))).toBe(true);
  });

  it('近义词任一个都算命中', () => {
    const r = scoreTalkContent('孩子去草地，风筝飞得高。', GROUPS);
    expect(r.hits).toEqual([true, true, true]);
  });

  it('一句都不相干 → 0 星，并给一句鼓励', () => {
    const r = scoreTalkContent('咕噜咕噜', GROUPS);
    expect(r.stars).toBe(0);
    expect(r.ratio).toBe(0);
    expect(r.tips[0]).toContain('慢慢说一遍');
    expect(contentVerdict(r)).toBe('还没对上');
  });

  it('空文本不报错', () => {
    const r = scoreTalkContent('   ', GROUPS);
    expect(r.stars).toBe(0);
    expect(r.clauses).toBe(0);
    expect(r.hits).toEqual([false, false, false]);
  });
});
