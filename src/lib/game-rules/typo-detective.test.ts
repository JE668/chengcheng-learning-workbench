import { describe, it, expect } from 'vitest';
import {
  TYPOS,
  TYPO_LEVELS,
  badText,
  buildTypoRun,
  normalizeTypoLevel,
  typoById,
  typoLevelConfig,
  typoOrderLine,
} from '@/lib/game-rules/typo-detective';

const HAN = /^[\u4e00-\u9fa5]$/;

describe('错别字侦探 typo-detective 规则层', () => {
  it('同一个种子给出同一批案子，换个种子就换一批', () => {
    const a = buildTypoRun(4242, 1);
    const b = buildTypoRun(4242, 1);
    const c = buildTypoRun(4243, 1);
    expect(a.map((r) => r.id)).toEqual(b.map((r) => r.id));
    expect(a.map((r) => r.options.join(''))).toEqual(b.map((r) => r.options.join('')));
    expect(a.map((r) => r.id)).not.toEqual(c.map((r) => r.id));
  });

  it('三档案数与放大镜次数', () => {
    expect(TYPO_LEVELS.map((c) => c.goal)).toEqual([6, 8, 10]);
    expect(TYPO_LEVELS.map((c) => c.magnifiers)).toEqual([4, 4, 3]);
    for (const lv of [1, 2, 3] as const) {
      const run = buildTypoRun(2026, lv);
      expect(run).toHaveLength(TYPO_LEVELS[lv - 1].goal);
    }
  });

  it('每件案子都是等长的错句，只有一个字被写错', () => {
    for (const entry of TYPOS) {
      const bad = badText(entry);
      expect(bad).toHaveLength(entry.text.length);
      const diff = Array.from(bad).filter((ch, i) => ch !== entry.text[i]);
      expect(diff).toHaveLength(1);
      expect(bad[entry.wrongIndex]).toBe(entry.typo);
      expect(bad[entry.wrongIndex]).not.toBe(entry.text[entry.wrongIndex]);
    }
  });

  it('案库数据自洽：id 唯一、正确字是单个汉字、干扰字不重复也不撞正确字', () => {
    const ids = new Set(TYPOS.map((t) => t.id));
    expect(ids.size).toBe(TYPOS.length);
    expect(TYPOS.length).toBeGreaterThanOrEqual(30);
    for (const entry of TYPOS) {
      const correct = entry.text[entry.wrongIndex];
      expect(HAN.test(correct)).toBe(true);
      expect(HAN.test(entry.typo)).toBe(true);
      expect(entry.distractors).toHaveLength(3);
      for (const d of entry.distractors) {
        expect(HAN.test(d)).toBe(true);
        expect(d).not.toBe(correct);
        expect(d).not.toBe(entry.typo);
      }
      expect(new Set(entry.distractors).size).toBe(3);
      expect(entry.tip.length).toBeGreaterThan(4);
      expect([1, 2, 3]).toContain(entry.level);
    }
  });

  it('案库里各档够出题：学徒只用一档，伙计能到二档，店长能到三档', () => {
    for (const lv of [1, 2, 3] as const) {
      const run = buildTypoRun(7, lv);
      const ids = run.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        const entry = typoById(id)!;
        expect(entry.level).toBeLessThanOrEqual(lv);
      }
    }
    const easy = buildTypoRun(7, 1).map((r) => typoById(r.id)!.level);
    expect(easy.every((lv) => lv === 1)).toBe(true);
  });

  it('每案的候选含正确字且只有一个，答案下标指向它', () => {
    for (const lv of [1, 2, 3] as const) {
      for (const round of buildTypoRun(99, lv)) {
        expect(round.options).toHaveLength(4);
        expect(new Set(round.options).size).toBe(4);
        expect(round.options[round.answerIndex]).toBe(round.correct);
        expect(round.options.filter((o) => o === round.correct)).toHaveLength(1);
        expect(round.chars[round.wrongIndex]).not.toBe(round.correct);
        expect(round.chars).toHaveLength(round.text.length);
      }
    }
  });

  it('案卷台词只报序号，不提前说出正确字', () => {
    const run = buildTypoRun(555, 3);
    run.forEach((round, i) => {
      // 台词是固定模板，只报序号；既不说正确字，也不抄侦探笔记。
      expect(round.orderLine).toBe(typoOrderLine(i));
      expect(round.orderLine).toContain('第 ' + (i + 1) + ' 案');
      expect(round.orderLine).not.toContain(round.tip);
      expect(round.orderLine).not.toContain(round.text);
    });
  });

  it('关卡钳制', () => {
    expect(normalizeTypoLevel(undefined)).toBe(1);
    expect(normalizeTypoLevel(0)).toBe(1);
    expect(normalizeTypoLevel(1.9)).toBe(1);
    expect(normalizeTypoLevel(2)).toBe(2);
    expect(normalizeTypoLevel(9)).toBe(3);
    expect(typoLevelConfig(3).magnifiers).toBe(3);
  });
});
