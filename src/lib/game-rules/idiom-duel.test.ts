import { describe, expect, it } from 'vitest';
import {
  IDIOM_BASE_SCORE,
  IDIOM_LEVELS,
  IDIOM_PERFECT_BONUS,
  IDIOM_STREAK_BONUS,
  IDIOM_WIN_QUILL_BONUS,
  IDIOM_WORDS,
  buildIdiomRun,
  idiomById,
  idiomConfig,
  idiomPrompt,
  normalizeIdiomLevel,
} from './idiom-duel';

describe('idiom-duel 规则层', () => {
  it('同一种子出的牌一样，换种子就换一批', () => {
    const a = buildIdiomRun(4242, 2);
    const b = buildIdiomRun(4242, 2);
    const c = buildIdiomRun(4243, 2);
    expect(a).toEqual(b);
    expect(a.map((r) => r.word.idiom)).not.toEqual(c.map((r) => r.word.idiom));
  });

  it('三档的局数、笔墨与牌数对得上', () => {
    expect(IDIOM_LEVELS.map((l) => l.goal)).toEqual([8, 10, 12]);
    expect(IDIOM_LEVELS.map((l) => l.quills)).toEqual([4, 4, 3]);
    expect(IDIOM_LEVELS.map((l) => l.options)).toEqual([4, 5, 6]);
    for (const lv of [1, 2, 3] as const) {
      const cfg = idiomConfig(lv);
      const rounds = buildIdiomRun(7, lv);
      expect(rounds.length).toBe(cfg.goal);
      for (const r of rounds) expect(r.cards.length).toBe(cfg.options);
    }
  });

  it('牌桌上只有一张能补全成语，其余都是同一位置的其他字', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const r of buildIdiomRun(99, lv)) {
        const right = r.word.idiom[r.word.blank];
        expect(r.cards[r.answer]).toBe(right);
        expect(new Set(r.cards).size).toBe(r.cards.length);
        expect(r.cards.filter((c) => c === right).length).toBe(1);
        for (const c of r.cards) expect(c.length).toBe(1);
      }
    }
  });

  it('题面只有一个空位，其余字和成语对得上', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const r of buildIdiomRun(2026, lv)) {
        expect(r.prompt).toBe(idiomPrompt(r.word));
        const chars = r.prompt.split(' ');
        expect(chars.length).toBe(4);
        expect(chars.filter((c) => c === '○').length).toBe(1);
        expect(chars.indexOf('○')).toBe(r.word.blank);
        const filled = chars.map((c, i) => (i === r.word.blank ? r.cards[r.answer] : c)).join('');
        expect(filled).toBe(r.word.idiom);
      }
    }
  });

  it('同一局里成语不重复，台词只报局号与题面', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildIdiomRun(2026, lv);
      const idioms = rounds.map((r) => r.word.idiom);
      expect(new Set(idioms).size).toBe(idioms.length);
      for (const r of rounds) {
        expect(r.orderLine).toContain('第 ' + r.id + ' 局');
        expect(r.orderLine).toContain(r.prompt);
        expect(r.orderLine).not.toContain(r.cards[r.answer]);
      }
    }
  });

  it('词表干净：四字成语、id 唯一、空位字在成语里，档位会钳制', () => {
    expect(IDIOM_WORDS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(IDIOM_WORDS.map((w) => w.id)).size).toBe(IDIOM_WORDS.length);
    expect(new Set(IDIOM_WORDS.map((w) => w.idiom)).size).toBe(IDIOM_WORDS.length);
    for (const w of IDIOM_WORDS) {
      expect(w.idiom.length).toBe(4);
      expect(w.blank).toBeGreaterThanOrEqual(0);
      expect(w.blank).toBeLessThan(4);
      expect(w.idiom[w.blank]).toBeTruthy();
      expect(w.meaning.length).toBeGreaterThan(2);
      expect(idiomById(w.id)).toBe(w);
    }
    expect(normalizeIdiomLevel(0)).toBe(1);
    expect(normalizeIdiomLevel(9)).toBe(3);
    expect(normalizeIdiomLevel(undefined)).toBe(1);
    expect(normalizeIdiomLevel(2.7)).toBe(2);
    expect(IDIOM_BASE_SCORE).toBe(12);
    expect(IDIOM_STREAK_BONUS).toBe(2);
    expect(IDIOM_PERFECT_BONUS).toBe(8);
    expect(IDIOM_WIN_QUILL_BONUS).toBe(10);
  });
});
