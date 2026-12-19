/**
 * 句子小火车的规则层：种子确定性、词卡架多集、干扰词口径、提示不泄题。
 */
import { describe, expect, it } from 'vitest';
import {
  SENTENCES,
  TRAIN_LEVELS,
  buildTrainRun,
  normalizeTrainLevel,
  sentenceById,
} from './sentence-builder';

function countOf(list: string[], w: string): number {
  return list.filter((x) => x === w).length;
}

describe('sentence-builder rules', () => {
  it('同一种子造出同一趟车，换种子换句子', () => {
    const a = buildTrainRun(4242, 1);
    const b = buildTrainRun(4242, 1);
    expect(a.map((r) => r.sentence.id)).toEqual(b.map((r) => r.sentence.id));
    expect(a[0].rack).toEqual(b[0].rack);

    const other = buildTrainRun(999, 1);
    expect(other.map((r) => r.sentence.id)).not.toEqual(a.map((r) => r.sentence.id));
  });

  it('三档车次数量固定，句子长度跟着档位走', () => {
    for (const [i, cfg] of TRAIN_LEVELS.entries()) {
      const lv = (i + 1) as 1 | 2 | 3;
      const rounds = buildTrainRun(77, lv);
      expect(rounds).toHaveLength(cfg.goal);
      for (const r of rounds) {
        expect(r.sentence.level).toBeLessThanOrEqual(lv);
        // 高档会把低档句子一起洗进来（先易后难），所以只卡「不超过本档最长」
        const cap = lv === 1 ? 4 : lv === 2 ? 5 : 8;
        expect(r.sentence.en.length).toBeLessThanOrEqual(cap);
        expect(r.sentence.en.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('词卡架 = 正确词 + 干扰词，且每个正确词的出现次数与句子一致', () => {
    const rounds = buildTrainRun(2026, 3);
    const cfg = TRAIN_LEVELS[2];
    for (const r of rounds) {
      expect(r.rack).toHaveLength(r.sentence.en.length + cfg.decoys);
      for (const w of r.sentence.en) {
        expect(countOf(r.rack, w)).toBe(countOf(r.sentence.en, w));
      }
      // 干扰词不能是这句里的词（否则「看起来也对」，练不到语序）
      const extra = r.rack.filter((w) => !r.sentence.en.includes(w));
      expect(extra).toHaveLength(cfg.decoys);
    }
  });

  it('提示行只说中文和图，不写英语拼写', () => {
    for (const r of buildTrainRun(31337, 2)) {
      expect(r.hintLine).toContain(r.sentence.zh);
      expect(r.hintLine).toContain(r.sentence.emoji);
      expect(r.hintLine).not.toContain(r.sentence.en.join(' '));
    }
  });

  it('档位钳制：0/负数归 1，超过 3 归 3，小数取整', () => {
    expect(normalizeTrainLevel(undefined)).toBe(1);
    expect(normalizeTrainLevel(0)).toBe(1);
    expect(normalizeTrainLevel(-5)).toBe(1);
    expect(normalizeTrainLevel(9)).toBe(3);
    expect(normalizeTrainLevel(2.9)).toBe(2);
  });

  it('句子表自洽：id 唯一、每句至少 3 词、三档都有货', () => {
    const ids = SENTENCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SENTENCES) {
      expect(s.en.length).toBeGreaterThanOrEqual(3);
      expect(s.zh.length).toBeGreaterThan(1);
      expect(s.emoji.length).toBeGreaterThan(0);
      expect(sentenceById(s.id)).toBe(s);
    }
    for (const lv of [1, 2, 3] as const) {
      expect(SENTENCES.filter((s) => s.level === lv).length).toBeGreaterThanOrEqual(
        TRAIN_LEVELS[lv - 1].goal
      );
    }
    expect(sentenceById('nope')).toBeUndefined();
  });
});
