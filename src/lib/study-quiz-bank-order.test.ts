// @vitest-environment node
/**
 * poem-fun 的 order 变体（诗句排序接龙）题库单测。
 * 排序题不再由客户端自报星级：题库在服务端生成「已排好的前 i 句 + 剩下的句子作为选项」，
 * 答案就是紧接着的下一句，判定与算星沿用统一的 /api/module-progress 通道。
 */
import { describe, expect, it } from 'vitest';
import { buildQuizRun, toPublicQuestion } from './study-quiz-bank';
import { POEMS } from './study-data/poems';

describe('poem-fun · order 变体（诗句排序服务端判分）', () => {
  const build = (seed: number) => buildQuizRun('poem-fun', 'order', seed) ?? [];

  it('同一 seed 出同一轮题，轮长 6', () => {
    const a = build(2026);
    const b = build(2026);
    expect(a.length).toBe(6);
    expect(a.map((q) => q.answer)).toEqual(b.map((q) => q.answer));
  });

  it('题面给出的「已排好」前几句与诗原文一致，答案就是紧接着的下一句', () => {
    for (const q of build(2026)) {
      if (q.prompt.t !== 'poemOrder') throw new Error('题面类型应为 poemOrder');
      const spec = q.prompt;
      const poem = POEMS.find((p) => p.title === spec.title);
      expect(poem, '题面里的诗名必须能在诗库里找到：' + spec.title).toBeTruthy();
      expect(poem!.author).toBe(spec.author);
      expect(spec.placed.length).toBeGreaterThanOrEqual(1);
      expect(spec.placed).toEqual(poem!.lines.slice(0, spec.placed.length));
      expect(q.answer).toBe(poem!.lines[spec.placed.length]);
    }
  });

  it('选项至少 2 个且必含答案，答案不重复', () => {
    for (const q of build(777)) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.filter((o) => o === q.answer).length).toBe(1);
    }
  });

  it('公开题面不含答案，也不泄露后面的句子', () => {
    for (const q of build(1234)) {
      const pub = toPublicQuestion(q) as { answer?: string; prompt: { placed?: string[] } };
      expect(pub.answer).toBeUndefined();
      expect(pub.prompt.placed ?? []).not.toContain(q.answer);
    }
  });
});
