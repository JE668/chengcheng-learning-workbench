import { describe, expect, it } from 'vitest';
import {
  buildQuest,
  questOptions,
  questSeed,
  MISTAKE_QUEST_RUN,
  type QuestMistakeSource,
} from './mistake-quest';

const ITEMS: QuestMistakeSource[] = [
  { id: 1, subject: '数学', kind: '口算', prompt: '3 + 4 = ?', answer: '7', wrong: '6' },
  { id: 2, subject: '数学', kind: '口算', prompt: '9 - 5 = ?', answer: '4', wrong: null },
  { id: 3, subject: '语文', kind: '拼音', prompt: '「好」的拼音？', answer: 'hǎo', wrong: 'hào' },
];

describe('错题闯关纯规则', () => {
  it('questSeed 对同一天稳定、对不同天不同', () => {
    expect(questSeed('2026-12-16')).toBe(questSeed('2026-12-16'));
    expect(questSeed('2026-12-16')).not.toBe(questSeed('2026-12-17'));
    expect(questSeed('2026-12-16')).toBeGreaterThanOrEqual(0);
  });

  it('选项包含正确答案且只出现一次，不用重复值', () => {
    const opts = questOptions(ITEMS[0], ITEMS.slice(1), 123);
    expect(opts.filter((o) => o === '7')).toHaveLength(1);
    expect(new Set(opts).size).toBe(opts.length);
    expect(opts).toContain('6');
    expect(opts.length).toBeLessThanOrEqual(4);
  });

  it('同一种子选项顺序不变，且不只由正确答案决定', () => {
    const a = questOptions(ITEMS[2], ITEMS.slice(0, 2), 42);
    const b = questOptions(ITEMS[2], ITEMS.slice(0, 2), 42);
    expect(a).toEqual(b);
    expect(a).toContain('hǎo');
    expect(a).toContain('hào');
  });

  it('同科其它错题答案优先做干扰项，不够再跨科补', () => {
    const item: QuestMistakeSource = {
      id: 9,
      subject: '数学',
      prompt: 'p',
      answer: '1',
      wrong: null,
    };
    const others: QuestMistakeSource[] = [
      { id: 10, subject: '英语', prompt: 'q', answer: 'cat' },
      { id: 11, subject: '数学', prompt: 'r', answer: '2' },
    ];
    const opts = questOptions(item, others, 7);
    expect(opts).toContain('1');
    expect(opts).toContain('2');
    expect(opts).toContain('cat');
  });

  it('上次错答与正确答案相同不会产生重复选项', () => {
    const opts = questOptions(
      { id: 12, subject: '语文', prompt: 'p', answer: 'B', wrong: ' B ' },
      [],
      5
    );
    expect(opts).toEqual(['B']);
  });

  it('buildQuest 保留题目顺序与字段，每题都有正确答案', () => {
    const seed = questSeed('2026-12-16');
    const quest = buildQuest(ITEMS, seed);
    expect(quest.map((q) => q.id)).toEqual([1, 2, 3]);
    expect(quest[0].prompt).toBe('3 + 4 = ?');
    expect(quest[0].kind).toBe('口算');
    expect(quest[0].sourceModule).toBeNull();
    for (const q of quest) expect(q.options).toContain(q.answer);
    expect(buildQuest(ITEMS, seed)).toEqual(quest);
  });

  it('一局最多 10 题，超出的到期错题留到下一局', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: 100 + i,
      subject: '数学',
      prompt: 'p' + i,
      answer: String(i),
    }));
    expect(buildQuest(many, 1)).toHaveLength(10);
  });

  it('一局参数是确定的电量与计分配置', () => {
    expect(MISTAKE_QUEST_RUN.maxBattery).toBeGreaterThan(0);
    expect(MISTAKE_QUEST_RUN.base).toBeGreaterThan(0);
  });
});
