import { describe, expect, it } from 'vitest';
import {
  CHINESE_LEVELS,
  FINAL_REVIEW_LEVELS,
  MATH_LEVELS,
  getLevel,
  levelsBySubject,
  runSeed,
  startRun,
  judgeQuestion,
  starsFor,
  summarizeRun,
  shuffleQuestion,
} from './index';
import { makeRng } from '@/lib/ga-engine';

describe('期末冲刺题库完整性', () => {
  it('数学 12 关、语文 8 关', () => {
    expect(MATH_LEVELS).toHaveLength(12);
    expect(CHINESE_LEVELS).toHaveLength(8);
    expect(FINAL_REVIEW_LEVELS).toHaveLength(20);
  });

  it('关卡 id 唯一、字段完整', () => {
    const ids = FINAL_REVIEW_LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const level of FINAL_REVIEW_LEVELS) {
      expect(level.title.length).toBeGreaterThan(0);
      expect(level.tag.length).toBeGreaterThan(0);
      expect(level.intro.length).toBeGreaterThan(0);
      expect(level.emoji.length).toBeGreaterThan(0);
      expect(level.questions.length).toBeGreaterThanOrEqual(6);
      expect(['math', 'chinese']).toContain(level.subject);
    }
  });

  it('每道题：id 唯一、4 个不重复选项、answer 落在正确范围、有解析', () => {
    const qids: string[] = [];
    for (const level of FINAL_REVIEW_LEVELS) {
      for (const q of level.questions) {
        qids.push(q.id);
        expect(q.options, q.id).toHaveLength(4);
        expect(new Set(q.options).size, q.id + ' 选项重复').toBe(4);
        expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
        expect(q.answer, q.id).toBeLessThan(q.options.length);
        expect(q.explain.trim().length, q.id).toBeGreaterThan(0);
        expect(q.prompt.trim().length, q.id).toBeGreaterThan(0);
      }
    }
    expect(new Set(qids).size).toBe(qids.length);
  });

  it('每个学科都能按科目录到关卡、能按 id 取到', () => {
    expect(levelsBySubject('math')).toHaveLength(12);
    expect(levelsBySubject('chinese')).toHaveLength(8);
    expect(getLevel('math-05')?.title).toContain('看图列式');
    expect(getLevel('chinese-05')?.title).toContain('古诗');
    expect(getLevel('nope')).toBeUndefined();
  });
});

describe('期末冲刺规则（纯函数）', () => {
  it('startRun：同一种子 → 选项顺序与答案下标完全一致；不同种子 → 排列变化', () => {
    const level = getLevel('math-01')!;
    const a = startRun(level, 12345);
    const b = startRun(level, 12345);
    expect(a.questions).toEqual(b.questions);
    for (const q of a.questions) {
      expect(judgeQuestion(q, q.answer)).toBe(true);
      expect(q.answer).not.toBe(-1);
    }
    const c = startRun(level, 999);
    const sameOrder = a.questions.every(
      (q, i) => q.options.join('|') === c.questions[i].options.join('|')
    );
    expect(sameOrder).toBe(false);
  });

  it('runSeed：关卡 id 与遍数决定种子；重复调用稳定', () => {
    expect(runSeed('math-01', 1)).toBe(runSeed('math-01', 1));
    expect(runSeed('math-01', 1)).not.toBe(runSeed('math-01', 2));
    expect(runSeed('math-01', 1)).toBeGreaterThanOrEqual(0);
  });

  it('shuffleQuestion 不改原题、答案跟着选项走', () => {
    const level = getLevel('chinese-01')!;
    const q = level.questions[0];
    const before = q.options.join('|');
    const out = shuffleQuestion(q, makeRng(7));
    expect(q.options.join('|')).toBe(before);
    expect(out.options[out.answer]).toBe(q.options[q.answer]);
  });

  it('星级：全对 3、≥80% 2、≥60% 1、否则 0', () => {
    expect(starsFor(10, 10)).toBe(3);
    expect(starsFor(8, 10)).toBe(2);
    expect(starsFor(6, 10)).toBe(1);
    expect(starsFor(5, 10)).toBe(0);
    expect(starsFor(4, 8)).toBe(0);
    expect(starsFor(5, 8)).toBe(1);
    expect(starsFor(7, 8)).toBe(2);
  });

  it('summarizeRun：统计正确数、星级，并记录错题（含当时选项顺序）', () => {
    const level = getLevel('math-01')!;
    const run = startRun(level, 42);
    const picks = run.questions.map((q, i) =>
      i < 2 ? (q.answer + 1) % q.options.length : q.answer
    );
    const s = summarizeRun(run, picks);
    expect(s.total).toBe(8);
    expect(s.correct).toBe(6);
    expect(s.stars).toBe(1);
    expect(s.wrong).toHaveLength(2);
    expect(s.wrong[0].picked).toBe(picks[0]);
    expect(s.wrong[0].question.options).toEqual(run.questions[0].options);
  });

  it('未作答（-1）算错', () => {
    const level = getLevel('chinese-01')!;
    const run = startRun(level, 1);
    const s = summarizeRun(run, []);
    expect(s.correct).toBe(0);
    expect(s.stars).toBe(0);
    expect(s.wrong).toHaveLength(run.questions.length);
  });
});
