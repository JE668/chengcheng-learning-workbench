import { describe, expect, it } from 'vitest';
import {
  BAKE_LEVELS,
  WORDS,
  buildBakeRun,
  normalizeBakeLevel,
  wordById,
} from '@/lib/game-rules/word-bake';

describe('word-bake 规则层', () => {
  it('同一个种子出同一批，换种子就换一批', () => {
    const a = buildBakeRun(2026, 2);
    const b = buildBakeRun(2026, 2);
    expect(a.map((r) => r.word.id)).toEqual(b.map((r) => r.word.id));
    expect(a.map((r) => r.tray)).toEqual(b.map((r) => r.tray));
    const seeds = new Set<string>();
    for (let s = 1; s <= 20; s += 1)
      seeds.add(
        buildBakeRun(s, 2)
          .map((r) => r.word.id)
          .join(',')
      );
    expect(seeds.size).toBeGreaterThan(5);
  });

  it('三档的单词数与单词难度都对得上，同一批不重复', () => {
    for (let lv = 1 as 1 | 2 | 3; lv <= 3; lv += 1) {
      const cfg = BAKE_LEVELS[lv - 1];
      const run = buildBakeRun(777, lv);
      expect(run).toHaveLength(cfg.goal);
      const ids = run.map((r) => r.word.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const r of run) expect(r.word.level).toBeLessThanOrEqual(lv);
    }
  });

  it('字母架一定拼得出这个单词，且长度按档位摆满', () => {
    for (let s = 1; s <= 30; s += 1) {
      for (let lv = 1 as 1 | 2 | 3; lv <= 3; lv += 1) {
        const cfg = BAKE_LEVELS[lv - 1];
        for (const round of buildBakeRun(s, lv)) {
          const letters = round.word.word.split('');
          const tray = round.tray.slice();
          for (const ch of letters) {
            const at = tray.indexOf(ch);
            expect(at).toBeGreaterThanOrEqual(0);
            tray.splice(at, 1);
          }
          expect(round.tray).toHaveLength(Math.max(cfg.tiles, letters.length));
          // 干扰字母不带这个单词里的字母，避免看起来「也对」
          for (const ch of tray) expect(letters).not.toContain(ch);
          for (const ch of round.tray) expect(ch).toMatch(/^[a-z]$/);
        }
      }
    }
  });

  it('点单台词带中文与英文，单词表里的条目都能查到', () => {
    for (const round of buildBakeRun(4242, 3)) {
      expect(round.orderLine).toContain(round.word.zh);
      expect(round.orderLine).toContain(round.word.emoji);
      // 点单不许把拼写直接写出来，否则拼读就没有难度了
      expect(round.orderLine).not.toContain(round.word.word);
      expect(wordById(round.word.id)?.word).toBe(round.word.word);
    }
    expect(wordById('not-a-word')).toBeUndefined();
  });

  it('档位钳制：越界都回落到学徒', () => {
    expect(normalizeBakeLevel(undefined)).toBe(1);
    expect(normalizeBakeLevel(0)).toBe(1);
    expect(normalizeBakeLevel(9)).toBe(1);
    expect(normalizeBakeLevel(2)).toBe(2);
    expect(normalizeBakeLevel(3)).toBe(3);
  });

  it('单词表 id 不重复、拼写与 id 一致', () => {
    const ids = WORDS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of WORDS) {
      expect(w.word).toBe(w.id);
      expect(w.word).toMatch(/^[a-z]{3,6}$/);
      expect(w.emoji.length).toBeGreaterThan(0);
      expect(w.zh.length).toBeGreaterThan(0);
    }
  });
});
