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
  runKey,
  questionPool,
  totalQuestions,
  basicQuestionCount,
  advancedQuestionCount,
} from './index';
import type { FinalReviewLevel, FinalReviewQuestion } from './index';
import { makeRng } from '@/lib/ga-engine';

function allQuestions(level: FinalReviewLevel): FinalReviewQuestion[] {
  return [...level.questions, ...(level.advancedQuestions ?? [])];
}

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

  it('每道题（基础 + 提升）：id 唯一、4 个不重复选项、answer 合法、有解析', () => {
    const qids: string[] = [];
    for (const level of FINAL_REVIEW_LEVELS) {
      const pool = allQuestions(level);
      expect(pool.length, level.id).toBeGreaterThan(0);
      for (const q of pool) {
        qids.push(q.id);
        expect(q.options, q.id).toHaveLength(4);
        expect(new Set(q.options).size, q.id + ' 选项重复').toBe(4);
        expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
        expect(q.answer, q.id).toBeLessThan(q.options.length);
        for (const opt of q.options) {
          expect(opt.trim().length, q.id + ' 有空选项').toBeGreaterThan(0);
          expect(opt, q.id + ' 占位选项').not.toContain('?');
        }
        expect(q.explain.trim().length, q.id).toBeGreaterThan(0);
        expect(q.prompt.trim().length, q.id).toBeGreaterThan(0);
      }
    }
    expect(new Set(qids).size).toBe(qids.length);
    expect(qids.length).toBe(totalQuestions());
  });

  it('题量：基础 251 题 + 提升 126 题 = 377 题', () => {
    expect(basicQuestionCount()).toBe(251);
    expect(advancedQuestionCount()).toBe(126);
    expect(totalQuestions()).toBe(377);
    for (const level of MATH_LEVELS) {
      if (level.kind === 'topic') {
        expect(level.questions, level.id).toHaveLength(12);
        expect(level.advancedQuestions, level.id).toHaveLength(6);
      } else {
        expect(level.questions, level.id).toHaveLength(16);
        expect(level.advancedQuestions, level.id).toHaveLength(8);
      }
    }
    for (const level of CHINESE_LEVELS) {
      if (level.kind === 'topic') {
        expect(level.questions, level.id).toHaveLength(12);
        expect(level.advancedQuestions, level.id).toHaveLength(6);
      } else {
        expect(level.questions, level.id).toHaveLength(15);
        expect(level.advancedQuestions, level.id).toHaveLength(8);
      }
    }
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
    expect(a.difficulty).toBe('basic');
    expect(a.questions).toHaveLength(12);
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

  it('提升难度：只出提升题池、带难度标记，同样的种子结果可复现', () => {
    const level = getLevel('math-01')!;
    const seed = runSeed(level.id, 1, 'advanced');
    const a = startRun(level, seed, 'advanced');
    const b = startRun(level, seed, 'advanced');
    expect(a.difficulty).toBe('advanced');
    expect(a.questions).toHaveLength(6);
    expect(a.questions.map((q) => q.id)).toEqual(level.advancedQuestions!.map((q) => q.id));
    expect(a.questions[0].options).toEqual(b.questions[0].options);
    expect(judgeQuestion(a.questions[0], a.questions[0].answer)).toBe(true);
    // 提升题与基础题的种子、题池都不同
    expect(seed).not.toBe(runSeed(level.id, 1));
    expect(questionPool(level, 'advanced')).toHaveLength(6);
    expect(questionPool(level, 'basic')).toHaveLength(12);
  });

  it('runKey：基础沿用关卡 id（兼容旧进度），提升加 :advanced 后缀', () => {
    expect(runKey('math-01')).toBe('math-01');
    expect(runKey('math-01', 'basic')).toBe('math-01');
    expect(runKey('math-01', 'advanced')).toBe('math-01:advanced');
  });

  it('runSeed：关卡 id、遍数、难度决定种子；重复调用稳定', () => {
    expect(runSeed('math-01', 1)).toBe(runSeed('math-01', 1));
    expect(runSeed('math-01', 1)).not.toBe(runSeed('math-01', 2));
    expect(runSeed('math-01', 1)).not.toBe(runSeed('math-01', 1, 'advanced'));
    expect(runSeed('math-01', 1, 'advanced')).toBe(runSeed('math-01', 1, 'advanced'));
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
    expect(s.total).toBe(12);
    expect(s.correct).toBe(10);
    expect(s.stars).toBe(2);
    expect(s.difficulty).toBe('basic');
    expect(s.wrong).toHaveLength(2);
    expect(s.wrong[0].picked).toBe(picks[0]);
    expect(s.wrong[0].question.options).toEqual(run.questions[0].options);
  });

  it('提升局的结算带 advanced 难度', () => {
    const level = getLevel('chinese-final')!;
    const run = startRun(level, runSeed(level.id, 1, 'advanced'), 'advanced');
    expect(run.questions).toHaveLength(8);
    const s = summarizeRun(
      run,
      run.questions.map((q) => q.answer)
    );
    expect(s.difficulty).toBe('advanced');
    expect(s.total).toBe(8);
    expect(s.stars).toBe(3);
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
