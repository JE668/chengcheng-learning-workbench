// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { HERO_CHAPTERS, storyChapters } from './story';
import { buildAutoQuiz, buildAutoStory, buildTagPractice } from './story-quiz';
import { mokoCollection } from './moko-collection';

const heroNames = new Set(HERO_CHAPTERS.map((c) => c.mokoName));
const autoMoko = mokoCollection.filter((m) => !heroNames.has(m.name));

describe('图鉴远征 · 按系列出题', () => {
  it('每只远征萌可都有 4 个互不相同的选项，答案下标合法，explain 含正确答案', () => {
    for (const m of autoMoko) {
      for (const childId of [undefined, 1, 2, 7]) {
        const q = buildAutoQuiz(m, childId);
        expect(q.q.length, m.name).toBeGreaterThan(6);
        expect(q.options, m.name).toHaveLength(4);
        expect(new Set(q.options).size, m.name).toBe(4);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(4);
        expect(q.explain, m.name).toBeTruthy();
        expect(q.explain, m.name).toContain(q.options[q.answer]);
        expect(q.tag, m.name).toBeTruthy();
        expect(Array.from(q.tag!).length, m.name + ' 的标签过长：' + q.tag).toBeLessThanOrEqual(8);
      }
    }
  });

  it('同一孩子每次拿到的题完全一致（确定性），不同孩子会有差异', () => {
    const m = autoMoko[0];
    expect(buildAutoQuiz(m, 3)).toEqual(buildAutoQuiz(m, 3));
    const a = JSON.stringify(autoMoko.map((x) => buildAutoQuiz(x, 1)));
    const b = JSON.stringify(autoMoko.map((x) => buildAutoQuiz(x, 2)));
    expect(a).not.toBe(b);
  });

  it('出题跟着系列走：皇室/公主出语文题，宝石/魔方出数学题，引导萌可出逻辑题', () => {
    const typesOf = (cat: string) =>
      new Set(autoMoko.filter((m) => m.category === cat).map((m) => buildAutoQuiz(m, 5).type));
    expect([...typesOf('royal')]).toEqual(['chinese']);
    expect([...typesOf('princess')]).toEqual(['chinese']);
    expect([...typesOf('jewel')]).toEqual(['math']);
    expect([...typesOf('mo')]).toEqual(['math']);
    expect([...typesOf('guide')]).toEqual(['logic']);
  });

  it('不再出「这一集遇到了哪只萌可」这种答案在题面上的送分题', () => {
    for (const m of autoMoko) {
      for (const childId of [1, 2, 3]) {
        expect(buildAutoQuiz(m, childId).q).not.toContain('遇到了哪只');
      }
    }
  });

  it('题型覆盖多种类型，标签覆盖多个类别', () => {
    const types = new Set<string>();
    const tags = new Set<string>();
    for (const m of autoMoko) {
      const q = buildAutoQuiz(m, 1);
      if (q.type) types.add(q.type);
      if (q.tag) tags.add(q.tag);
    }
    expect(types.size).toBeGreaterThanOrEqual(3);
    expect(tags.size).toBeGreaterThanOrEqual(12);
  });
});

describe('图鉴远征 · 按系列写正文', () => {
  it('每集 3 段，带萌可名字与口头禅', () => {
    for (const m of autoMoko) {
      const p = buildAutoStory(m).paragraphs;
      expect(p, m.name).toHaveLength(3);
      expect(p[0], m.name).toContain(m.name);
      expect(p[1], m.name).toContain(m.line);
    }
  });

  it('正文不再是同一句模板：不同系列的第一段不一样', () => {
    const byCat = new Map<string, string>();
    for (const m of autoMoko) {
      const first = buildAutoStory(m).paragraphs[0].replace(m.name, '');
      byCat.set(m.category, first);
    }
    expect(new Set(byCat.values()).size).toBeGreaterThanOrEqual(10);
  });
});

describe('主线 9 集也带题型标签', () => {
  it('洗牌没有把 type / tag 弄丢', () => {
    for (const h of HERO_CHAPTERS) {
      const c = storyChapters.find((x) => x.id === h.id)!;
      expect(c.quiz?.type, h.id).toBe(h.quiz?.type);
      expect(c.quiz?.tag, h.id).toBe(h.quiz?.tag);
      expect(c.quiz?.answer, h.id).toBeGreaterThanOrEqual(0);
      expect(c.quiz?.options[c.quiz!.answer], h.id).toBe(h.quiz?.options[h.quiz!.answer]);
    }
  });
});

describe('只练这一类（故事题练习）', () => {
  it('按题型凑出一组：题量够、题型一致、四个选项合法且不重复', () => {
    const qs = buildTagPractice(autoMoko, '表内乘法', 7, 6);
    expect(qs).toHaveLength(6);
    for (const q of qs) {
      expect(q.tag).toBe('表内乘法');
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options[q.answer]).toBeTruthy();
    }
    expect(new Set(qs.map((q) => q.q)).size).toBe(6);
  });

  it('同一个种子同一组题，换种子换一组', () => {
    const a = buildTagPractice(autoMoko, '表内乘法', 7, 6);
    const b = buildTagPractice(autoMoko, '表内乘法', 7, 6);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const c = buildTagPractice(autoMoko, '表内乘法', 8, 6);
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a));
  });

  it('没出过的题型、主线独有题型、空题型都返回空数组', () => {
    expect(buildTagPractice(autoMoko, '不存在的题型', 7, 6)).toEqual([]);
    expect(buildTagPractice(autoMoko, '故事理解', 7, 6)).toEqual([]);
    expect(buildTagPractice(autoMoko, '', 7, 6)).toEqual([]);
    expect(buildTagPractice(autoMoko, '表内乘法', 7, 0)).toEqual([]);
  });

  it('要几道给几道，池子不够时全给', () => {
    expect(buildTagPractice(autoMoko, '表内乘法', 3, 3)).toHaveLength(3);
    const many = buildTagPractice(autoMoko, '表内乘法', 3, 99);
    expect(many.length).toBeGreaterThanOrEqual(6);
    expect(many.length).toBeLessThanOrEqual(99);
  });

  it('题库里出现过的题型都能单独练', () => {
    const tags = new Set<string>();
    for (const m of autoMoko) {
      for (const childId of [1, 2, 3]) {
        const t = buildAutoQuiz(m, childId).tag;
        if (t) tags.add(t);
      }
    }
    for (const tag of tags) {
      expect(buildTagPractice(autoMoko, tag, 5, 1).length, tag).toBeGreaterThan(0);
    }
  });
});
