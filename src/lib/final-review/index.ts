/**
 * 📚 期末冲刺 · 题库汇总入口
 */
import { MATH_LEVELS } from './math-data';
import { CHINESE_LEVELS } from './chinese-data';
import type { FinalReviewLevel, FinalReviewSubject } from './types';

export * from './types';
export * from './rules';
export * from './progress';
export { MATH_LEVELS, CHINESE_LEVELS };

export const FINAL_REVIEW_LEVELS: FinalReviewLevel[] = [...MATH_LEVELS, ...CHINESE_LEVELS];

export const FINAL_REVIEW_LEVEL_COUNTS: Record<FinalReviewSubject, number> = {
  math: MATH_LEVELS.length,
  chinese: CHINESE_LEVELS.length,
};

export const FINAL_REVIEW_SUBJECT_META: Record<
  FinalReviewSubject,
  { label: string; emoji: string; tone: 'sky' | 'rose' }
> = {
  math: { label: '数学', emoji: '🔢', tone: 'sky' },
  chinese: { label: '语文', emoji: '📖', tone: 'rose' },
};

export function levelsBySubject(subject: FinalReviewSubject): FinalReviewLevel[] {
  return FINAL_REVIEW_LEVELS.filter((l) => l.subject === subject);
}

export function getLevel(id: string): FinalReviewLevel | undefined {
  return FINAL_REVIEW_LEVELS.find((l) => l.id === id);
}

export function totalQuestions(): number {
  return FINAL_REVIEW_LEVELS.reduce((n, l) => n + l.questions.length, 0);
}
