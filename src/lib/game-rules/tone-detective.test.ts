// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  TONE_BAKE_LEVELS,
  TONE_WORDS,
  buildToneBakeRun,
  normalizeToneLevel,
  toneLevelConfig,
} from '@/lib/game-rules/tone-detective';

/** 五度调号：判断 marked 与 tone 是否对得上（防手抄字表时标错声调）。 */
const MARKS: Record<number, string[]> = {
  1: ['ā', 'ē', 'ī', 'ō', 'ū', 'ǖ'],
  2: ['á', 'é', 'í', 'ó', 'ú', 'ǘ'],
  3: ['ǎ', 'ě', 'ǐ', 'ǒ', 'ǔ', 'ǚ'],
  4: ['à', 'è', 'ì', 'ò', 'ù', 'ǜ'],
};

describe('声调烤炉规则层', () => {
  it('同一种子生成的炉次完全一致，换种子会变', () => {
    const a = buildToneBakeRun(4242, 2).map((r) => r.word.id);
    const b = buildToneBakeRun(4242, 2).map((r) => r.word.id);
    const c = buildToneBakeRun(4243, 2).map((r) => r.word.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('三档的炉数与烤糊次数按关卡递进', () => {
    for (let lv = 1; lv <= 3; lv++) {
      const cfg = TONE_BAKE_LEVELS[lv - 1];
      const rounds = buildToneBakeRun(99, lv);
      expect(rounds.length).toBe(cfg.goal);
      expect(toneLevelConfig(lv)).toBe(cfg);
    }
    expect(TONE_BAKE_LEVELS.map((c) => c.burns)).toEqual([3, 3, 2]);
  });

  it('一局内不重复同一个字；每炉的点单台词只说炉次、不泄题', () => {
    const rounds = buildToneBakeRun(777, 3);
    const ids = rounds.map((r) => r.word.id);
    expect(new Set(ids).size).toBe(ids.length);
    rounds.forEach((r, i) => {
      expect(r.orderLine).toContain('第 ' + (i + 1) + ' 炉');
      expect(r.orderLine).not.toContain(r.word.marked);
      expect(r.orderLine).not.toContain(r.word.han);
    });
  });

  it('入门档不出现同音干扰，进阶以上才放进 mā/má/mǎ', () => {
    const easy = buildToneBakeRun(2026, 1).map((r) => r.word);
    expect(easy.some((w) => w.syl === 'ma' && w.tone !== 1)).toBe(false);
    // 进阶档的池子里含 mā/má/mǎ；单个种子不保证抽到，扫一批种子确认真的会出
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      for (const r of buildToneBakeRun(seed, 2)) if (r.word.syl === 'ma') seen.add(r.word.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('字表的 id 唯一、调号与声调一致、都是单字', () => {
    const ids = TONE_WORDS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of TONE_WORDS) {
      expect(w.han).toHaveLength(1);
      // 去掉调号后必须等于不带调的拼音（yú → yu 这种也要对得上）
      const bare = w.marked
        .replace(/[āáǎà]/g, 'a')
        .replace(/[ēéěè]/g, 'e')
        .replace(/[īíǐì]/g, 'i')
        .replace(/[ōóǒò]/g, 'o')
        .replace(/[ūúǔù]/g, 'u')
        .replace(/[ǖǘǚǜ]/g, 'ü');
      expect(bare).toBe(w.syl);
      expect(MARKS[w.tone].some((m) => w.marked.includes(m))).toBe(true);
    }
  });

  it('关卡号被钳制在 1..3', () => {
    expect(normalizeToneLevel(undefined)).toBe(1);
    expect(normalizeToneLevel(0)).toBe(1);
    expect(normalizeToneLevel(2.7)).toBe(2);
    expect(normalizeToneLevel(9)).toBe(3);
  });
});
