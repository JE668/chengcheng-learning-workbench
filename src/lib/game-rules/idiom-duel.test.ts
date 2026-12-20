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
  rivalOk,
  rivalPlan,
  rivalScoreOf,
  rivalSteals,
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

  it('萌可的计划由种子定死，档位越高它越准', () => {
    for (const lv of [1, 2, 3] as const) {
      expect(rivalPlan(2026, lv)).toEqual(rivalPlan(2026, lv));
      expect(rivalPlan(2026, lv).length).toBe(idiomConfig(lv).goal);
    }
    expect(rivalPlan(2026, 1)).not.toEqual(rivalPlan(2027, 1));
    const rate = (lv: 1 | 2 | 3) => {
      let hit = 0;
      let all = 0;
      for (let s = 1; s <= 200; s += 1) {
        const plan = rivalPlan(s, lv);
        hit += rivalOk(plan, plan.length);
        all += plan.length;
      }
      return hit / all;
    };
    expect(rate(1)).toBeLessThan(rate(3));
    expect(rate(1)).toBeGreaterThan(0.25);
    expect(rate(3)).toBeLessThan(0.9);
  });

  it('萌可每答对 3 局顺走一支笔墨，比分按每局 10 分算', () => {
    const plan = [true, true, true, true, true, true, false, true];
    expect(rivalOk(plan, 8)).toBe(7);
    expect(rivalScoreOf(plan, 8)).toBe(70);
    expect(rivalSteals(plan, 8)).toBe(2);
    expect(rivalSteals(plan, 3)).toBe(1);
    expect(rivalSteals(plan, 2)).toBe(0);
    expect(rivalSteals([], 5)).toBe(0);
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
