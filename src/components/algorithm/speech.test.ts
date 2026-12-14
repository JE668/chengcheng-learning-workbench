/**
 * 算法页朗读脚本（speech.ts）的回归测试。
 *
 * 对应缺陷：旧实现每推进一步就把题目从头念一遍（三步的题念三遍题目），
 * 完成页的「听萌可讲一遍」又念 explain + 链上每个等式 + 结论（同一道题听三遍），
 * 而练习页预取的却是纯题目文本，缓存键永远对不上。
 */
import { describe, it, expect } from 'vitest';
import type { AlgorithmQuestion } from '@/lib/algorithm/types';
import { buildNarration, buildQuestionSpeech, dedupeSpeech, stepSpeech } from './speech';

const question: AlgorithmQuestion = {
  id: 'making-ten-9-5-1',
  topicId: 'making-ten',
  prompt: '9 + 5 = ?',
  digits: [9, 5],
  operator: '+',
  answer: 14,
  stepFields: [
    {
      id: 'step1',
      title: '第一步：把 5 拆开',
      description: '看到 9，要想到 1',
      display: '5 = 1 + ?',
      inputs: [],
      hint: '9 加 1 等于 10',
    },
    {
      id: 'step2',
      title: '第二步：凑成 10',
      description: '把 9 和 1 相加',
      display: '9 + 1 = ?',
      inputs: [],
      hint: '9 + 1 = 10',
    },
    {
      id: 'step3',
      title: '第三步：加上剩余',
      description: '10 加上剩下的 4',
      display: '10 + 4 = ?',
      inputs: [],
      hint: '10 + 4 = 14',
    },
  ],
  explain: '9 加 5，把 5 拆成 1 和 4。9 + 1 = 10，10 + 4 = 14',
};

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe('buildQuestionSpeech · 一题三段，题目只念一次', () => {
  const speech = buildQuestionSpeech(question);

  it('prompt 是纯题目文本', () => {
    expect(speech.prompt).toBe('九 加 五 等于 几');
  });

  it('入口句 = 题目 + 第一步，题目只出现一次', () => {
    expect(speech.entry).toContain(speech.prompt);
    expect(count(speech.entry, speech.prompt)).toBe(1);
    expect(speech.entry).toContain('把 五 拆开');
  });

  it('后续步骤只念本步，不再重复题目', () => {
    expect(speech.steps).toHaveLength(3);
    for (const step of speech.steps.slice(1)) {
      expect(step).not.toContain(speech.prompt);
    }
  });

  it('完成句只报答案', () => {
    expect(speech.done).toContain('十四');
    expect(speech.done).not.toContain(speech.prompt);
  });
});

describe('stepSpeech · 去前缀与去重', () => {
  it('去掉「第一步：」并把数字读成汉字', () => {
    const text = stepSpeech({ title: '第一步：把 5 拆开', display: '5 = 1 + ?' });
    expect(text.startsWith('把 五 拆开')).toBe(true);
    expect(text).toContain('五 等于 一 加 几');
  });

  it('display 与标题重复时只念一次', () => {
    const text = stepSpeech({ title: '第二步：10', display: '10' });
    expect(count(text, '十')).toBe(1);
  });
});

describe('buildNarration · 听萌可讲一遍只念一遍', () => {
  it('explain 已含答案时不再补结论', () => {
    const narration = buildNarration(question);
    expect(count(narration, '十四')).toBe(1);
    expect(narration).not.toContain('所以');
  });

  it('explain 不含答案时补一句结论', () => {
    const narration = buildNarration({
      ...question,
      explain: '把一个加数拆开，凑成 10 再加剩下的',
    });
    expect(narration).toContain('所以');
    expect(narration).toContain('十四');
  });
});

describe('dedupeSpeech · 相邻重复句只留一句', () => {
  it('去掉相邻重复', () => {
    expect(dedupeSpeech(['凑成 十', '凑成 十', '加上 四'])).toBe('凑成 十。加上 四');
  });

  it('空串与空白被忽略', () => {
    expect(dedupeSpeech(['', '  ', '凑成 十'])).toBe('凑成 十');
  });
});
