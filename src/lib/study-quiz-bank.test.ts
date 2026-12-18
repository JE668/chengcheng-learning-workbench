// @vitest-environment node
/**
 * 学习闯关服务端题库（study-quiz-bank）确定性 / 覆盖度 / 算星规则单测。
 * 参考 Game-Anything：同一 seed 必须重放出同一轮题；题面不含答案；15 种题面描述符全部有题库产出。
 */
import { describe, expect, it } from 'vitest';
import { buildQuizRun, toPublicQuestion, QUIZ_GAME_SUBJECT } from './study-quiz-bank';
import {
  SERVER_QUIZ_MODULES,
  allowsLegacySelfReport,
  isServerScoredQuizModule,
  normalizeQuizVariant,
  quizAccuracyPct,
  resolveQuizRoundSize,
  starsForRound,
  type BankQuizQuestion,
} from './study-quiz-meta';

const KEYS = Object.keys(SERVER_QUIZ_MODULES);

describe('SERVER_QUIZ_MODULES 清单', () => {
  it('18 个学习模块全部走服务端判分，不再有任何模块允许客户端自报星级', () => {
    expect(KEYS.length).toBe(18);
    for (const k of KEYS) {
      expect(isServerScoredQuizModule(k)).toBe(true);
      expect(allowsLegacySelfReport(k)).toBe(false);
    }
    expect(allowsLegacySelfReport('pinyin')).toBe(true);
    expect(isServerScoredQuizModule('pinyin')).toBe(false);
    expect(QUIZ_GAME_SUBJECT['mult-table']).toBe('math');
    expect(QUIZ_GAME_SUBJECT['word-form']).toBe('chinese');
    expect(QUIZ_GAME_SUBJECT['phonics']).toBe('english');
  });

  it('variant 规范化与轮长', () => {
    expect(normalizeQuizVariant('poem-fun', undefined)).toBe('picture');
    expect(normalizeQuizVariant('poem-fun', 'feihua')).toBe('feihua');
    expect(normalizeQuizVariant('poem-fun', 'order')).toBe('order');
    expect(resolveQuizRoundSize('poem-fun', 'order')).toBe(6);
    expect(normalizeQuizVariant('poem-fun', 'bogus')).toBe('picture');
    expect(normalizeQuizVariant('mult-table', undefined)).toBe('default');
    expect(resolveQuizRoundSize('poem-fun', 'picture')).toBe(6);
    expect(resolveQuizRoundSize('poem-fun', 'feihua')).toBe(8);
    expect(resolveQuizRoundSize('proverbs')).toBe(5);
    expect(resolveQuizRoundSize('mult-table')).toBe(10);
    expect(resolveQuizRoundSize('not-a-module')).toBeNull();
  });
});

describe('buildQuizRun 出题', () => {
  it('每个模块（含 poem-fun 两个变体）都能出满一轮，选项含答案且不重复，种子可复现', () => {
    for (const key of KEYS) {
      const variants = SERVER_QUIZ_MODULES[key].variants
        ? Object.keys(SERVER_QUIZ_MODULES[key].variants!)
        : [undefined];
      for (const variant of variants) {
        const resolved = normalizeQuizVariant(key, variant);
        const run = buildQuizRun(key, variant, 20261217);
        expect(run, key + '/' + resolved + ' 没出题').toBeTruthy();
        const qs = run as BankQuizQuestion[];
        expect(qs.length, key + ' 轮长不对').toBe(resolveQuizRoundSize(key, resolved));
        const again = buildQuizRun(key, variant, 20261217);
        expect(again, key + ' 同种子结果不一致').toEqual(qs);
        const seen = new Set<string>();
        for (const q of qs) {
          expect(q.options.length, key + ' 选项太少').toBeGreaterThanOrEqual(2);
          expect(q.options, key + ' 选项里没有答案').toContain(q.answer);
          expect(new Set(q.options).size, key + ' 选项重复:' + q.options.join('|')).toBe(
            q.options.length
          );
          expect(q.kind.length).toBeGreaterThan(0);
          expect(q.prompt && typeof q.prompt.t).toBe('string');
          // 同一轮尽量不出重复题（题干+答案去重）
          const fp = JSON.stringify(q.prompt) + '::' + q.answer;
          expect(seen.has(fp), key + ' 同轮重复题: ' + fp).toBe(false);
          seen.add(fp);
        }
      }
    }
    expect(buildQuizRun('not-a-module', undefined, 1)).toBeNull();
  });

  it('不同种子给出不同顺序（至少整轮 JSON 不同）', () => {
    const a = JSON.stringify(buildQuizRun('mult-table', 'default', 1));
    const b = JSON.stringify(buildQuizRun('mult-table', 'default', 2));
    expect(a).not.toBe(b);
  });

  it('答案保留在服务端题库，toPublicQuestion 剥离 answer', () => {
    const run = buildQuizRun('proverbs', undefined, 99)!;
    for (const q of run) {
      const pub = toPublicQuestion(q);
      expect('answer' in pub).toBe(false);
      expect(JSON.stringify(pub)).not.toContain('"answer"');
      expect(pub.options).toEqual(q.options);
      expect(pub.prompt).toEqual(q.prompt);
      expect(typeof q.answer).toBe('string');
      expect(q.answer.length).toBeGreaterThan(0);
    }
  });

  it('15 种题面描述符全部有题库产出（视图 QuizPromptView 每种都有渲染分支）', () => {
    const types = new Set<string>();
    let hasUnitWord = false;
    for (const seed of [1, 7, 42, 20261217]) {
      for (const key of KEYS) {
        const variants = SERVER_QUIZ_MODULES[key].variants
          ? Object.keys(SERVER_QUIZ_MODULES[key].variants!)
          : [undefined];
        for (const variant of variants) {
          for (const q of buildQuizRun(key, variant, seed)!) {
            types.add(q.prompt.t);
            if (q.prompt.t === 'wordForm' && q.prompt.chapter !== undefined && q.prompt.unit) {
              hasUnitWord = true;
            }
          }
        }
      }
    }
    expect([...types].sort()).toEqual(
      [
        'antonym',
        'clock',
        'compare',
        'feihua',
        'ordinal',
        'phonics',
        'pinyinBlend',
        'poemOrder',
        'poemPicture',
        'proverb',
        'quantifier',
        'reading',
        'riddle',
        'sentenceBlank',
        'text',
        'wordForm',
      ].sort()
    );
    expect(hasUnitWord, '单元组词题应带 chapter/unit 小字').toBe(true);
  });
});

describe('服务端算星规则', () => {
  it('正确率 ≥90% 3 星、≥70% 2 星、否则 1 星（参与即 1 星）', () => {
    expect(starsForRound(9, 10)).toBe(3);
    expect(starsForRound(10, 11)).toBe(3);
    expect(starsForRound(7, 10)).toBe(2);
    expect(starsForRound(5, 7)).toBe(2);
    expect(starsForRound(6, 10)).toBe(1);
    expect(starsForRound(0, 0)).toBe(1);
  });

  it('正确率取整百分比', () => {
    expect(quizAccuracyPct(5, 6)).toBe(83);
    expect(quizAccuracyPct(1, 1)).toBe(100);
    expect(quizAccuracyPct(0, 0)).toBe(0);
  });
});
