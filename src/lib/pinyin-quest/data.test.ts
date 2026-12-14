// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PAPERS, allPairs, allSyllables, allWholeSyllables, getPaper } from './data';

describe('拼音闯关数据（五份练习卷）', () => {
  it('五卷齐全，卷号与标题对应', () => {
    expect(PAPERS).toHaveLength(5);
    expect(PAPERS.map((p) => p.no)).toEqual([1, 2, 3, 4, 5]);
    for (const paper of PAPERS) {
      expect(getPaper(paper.id)).toBe(paper);
      expect(paper.title).toContain('练习卷');
      expect(paper.words).toHaveLength(4);
    }
  });

  it('五卷合计覆盖 16 个整体认读音节，且不重不漏', () => {
    const whole = allWholeSyllables();
    expect(whole).toHaveLength(16);
    expect(new Set(whole).size).toBe(16);
    for (const syl of [
      'zhi',
      'chi',
      'shi',
      'ri',
      'zi',
      'ci',
      'si',
      'yi',
      'wu',
      'yu',
      'ye',
      'yue',
      'yuan',
      'yin',
      'yun',
      'ying',
    ]) {
      expect(whole).toContain(syl);
    }
  });

  it('所有拼音只用 ASCII g 与标准声调字母（没有 U+0261 ɡ）', () => {
    const text = JSON.stringify(PAPERS);
    expect(text.includes('\u0261')).toBe(false);
    for (const paper of PAPERS) {
      for (const word of paper.words) {
        expect(word.syllables.length).toBe(word.han.length);
      }
      for (const char of paper.sentence.chars) {
        expect(char.hz).toHaveLength(1);
        expect(char.py.length).toBeGreaterThan(0);
      }
    }
  });

  it('每卷三个声母/韵母对立对都带两侧例题', () => {
    for (const paper of PAPERS) {
      expect(paper.initials).toHaveLength(2);
      expect(paper.finals).toHaveLength(3);
      for (const pair of [...paper.initials, ...paper.finals]) {
        expect(pair.a).not.toBe(pair.b);
        expect(pair.aProbes.length).toBeGreaterThan(0);
        expect(pair.bProbes.length).toBeGreaterThan(0);
        for (const probe of [...pair.aProbes, ...pair.bProbes]) {
          expect(probe.han).toHaveLength(1);
          expect(probe.py.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('对立对 key 全局唯一，方便错音统计', () => {
    const keys = allPairs().map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('拼词候选音节都能拆出声母（拼装台需要声母盘）', () => {
    const pool = allSyllables();
    expect(pool.length).toBeGreaterThan(20);
    for (const item of pool) {
      expect(item.han.length).toBe(1);
      expect(item.py).toBe(item.py.trim());
    }
  });
});
