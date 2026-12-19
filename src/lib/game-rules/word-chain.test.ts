import { describe, expect, it } from 'vitest';
import { makeRng } from '@/lib/ga-engine';
import { charPool, lastChar, makeQuestion } from './word-chain';

const rng = (seed: number) => makeRng(seed);

describe('word-chain 规则层', () => {
  it('同 seed 出同一道题，题序可复现', () => {
    const a = makeQuestion(rng(20261219));
    const b = makeQuestion(rng(20261219));
    expect(a).toEqual(b);
  });

  it('题面词的尾字就是下一道词的首字，正确词不会等于题面词', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const q = makeQuestion(rng(seed));
      expect(q.correct[0]).toBe(lastChar(q.prompt));
      expect(q.correct).not.toBe(q.prompt);
    }
  });

  it('四个选项互不重复且包含正确词', () => {
    const q = makeQuestion(rng(7));
    expect(q.choices.length).toBe(4);
    expect(new Set(q.choices).size).toBe(4);
    expect(q.choices).toContain(q.correct);
  });

  it('上一题不会被再出一次', () => {
    const first = makeQuestion(rng(99));
    const second = makeQuestion(rng(99), first.prompt);
    expect(second.prompt).not.toBe(first.prompt);
  });

  it('字块池 = 正确第二字 + 3 个不重复的干扰字', () => {
    const q = makeQuestion(rng(31));
    const pool = charPool(lastChar(q.prompt), q.correct);
    expect(pool[0]).toBe(q.correct.slice(1));
    expect(pool.length).toBe(4);
    expect(new Set(pool).size).toBe(4);
    expect(charPool(lastChar(q.prompt), q.correct)).toEqual(pool);
  });

  it('干扰字不会和首字拼出真词（『天』下面挑不出『气』）', () => {
    const pool = charPool('天', '天空');
    expect(pool[0]).toBe('空');
    expect(pool).not.toContain('气');
  });
});
