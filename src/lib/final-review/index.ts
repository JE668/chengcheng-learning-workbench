/**
 * 📚 期末冲刺 · 题库汇总入口
 *
 * 组合层：原题（基础正卷）+ 扩容题库（基础补充 / 提升题池）在这里拼好，
 * 规则与视图只认 FinalReviewLevel，不关心题目来自哪个文件。
 */
import { MATH_LEVELS as MATH_BASE } from './math-data';
import { CHINESE_LEVELS as CHINESE_BASE } from './chinese-data';
import { MATH_ADVANCED, MATH_BASIC_EXTRA } from './math-expansion';
import { CHINESE_ADVANCED, CHINESE_BASIC_EXTRA } from './chinese-expansion';
import type { FinalReviewLevel, FinalReviewQuestion, FinalReviewSubject } from './types';

export * from './types';
export * from './rules';
export * from './progress';

function expandLevels(
  base: FinalReviewLevel[],
  basicExtra: Record<string, FinalReviewQuestion[]>,
  advanced: Record<string, FinalReviewQuestion[]>
): FinalReviewLevel[] {
  return base.map((level) => ({
    ...level,
    questions: [...level.questions, ...(basicExtra[level.id] ?? [])],
    advancedQuestions: advanced[level.id] ?? [],
  }));
}

export const MATH_LEVELS: FinalReviewLevel[] = expandLevels(
  MATH_BASE,
  MATH_BASIC_EXTRA,
  MATH_ADVANCED
);
export const CHINESE_LEVELS: FinalReviewLevel[] = expandLevels(
  CHINESE_BASE,
  CHINESE_BASIC_EXTRA,
  CHINESE_ADVANCED
);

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

/** 全部题数（基础 + 提升，去重后按关卡累计）。 */
export function totalQuestions(): number {
  return FINAL_REVIEW_LEVELS.reduce(
    (n, l) => n + l.questions.length + (l.advancedQuestions?.length ?? 0),
    0
  );
}

/** 只算基础题池的题数（模拟卷正卷长度）。 */
export function basicQuestionCount(): number {
  return FINAL_REVIEW_LEVELS.reduce((n, l) => n + l.questions.length, 0);
}

/** 只算提升题池的题数。 */
export function advancedQuestionCount(): number {
  return FINAL_REVIEW_LEVELS.reduce((n, l) => n + (l.advancedQuestions?.length ?? 0), 0);
}
