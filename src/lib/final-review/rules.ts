/**
 * 🎲 期末冲刺 · 规则（纯函数）
 *
 * 对齐 Game-Anything 的三条：
 *  - 确定性：同一 (关卡, 种子) 永远得到同一份题目与选项顺序（?seed= 可复盘）；
 *  - 规则与视图分离：这里只算「这一局出什么题、得几星、错哪些」，不碰 DOM；
 *  - 即时反馈：judgeQuestion 单题判对错，结算 summarizeRun 生成本局复盘。
 */
import { makeRng } from '@/lib/ga-engine';
import type {
  FinalReviewAnswer,
  FinalReviewDifficulty,
  FinalReviewLevel,
  FinalReviewQuestion,
  FinalReviewRun,
} from './types';

/** 关卡 id + 第几遍 + 难度 → 稳定种子（FNV-1a 的 32 位折叠）。 */
export function runSeed(
  levelId: string,
  attempt = 1,
  difficulty: FinalReviewDifficulty = 'basic'
): number {
  let h = 0x811c9dc5;
  const s = levelId + '#' + attempt + (difficulty === 'advanced' ? '#advanced' : '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 这一局从哪个题池出题：基础 = questions，提升 = advancedQuestions（没有则空池）。 */
export function questionPool(
  level: FinalReviewLevel,
  difficulty: FinalReviewDifficulty = 'basic'
): FinalReviewQuestion[] {
  return difficulty === 'advanced' ? (level.advancedQuestions ?? []) : level.questions;
}

/** 进度表里的键：基础沿用关卡 id（兼容旧记录），提升加 :advanced 后缀。 */
export function runKey(levelId: string, difficulty: FinalReviewDifficulty = 'basic'): string {
  return difficulty === 'advanced' ? levelId + ':advanced' : levelId;
}

/** 单题：用种子洗牌选项，answer 同步改写下标。原题对象不修改。 */
export function shuffleQuestion(
  q: FinalReviewQuestion,
  rng: ReturnType<typeof makeRng>
): FinalReviewQuestion {
  const order = rng.shuffle(q.options.map((_, i) => i));
  const options = order.map((i) => q.options[i]);
  const answer = order.indexOf(q.answer);
  return { ...q, options, answer };
}

/** 开一局：种子决定选项顺序（不同种子 = 不同排列，题目内容不变）；难度决定题池。 */
export function startRun(
  level: FinalReviewLevel,
  seed: number,
  difficulty: FinalReviewDifficulty = 'basic'
): FinalReviewRun {
  const rng = makeRng(seed);
  const questions = questionPool(level, difficulty).map((q) => shuffleQuestion(q, rng));
  return { level, questions, seed, difficulty };
}

/** 单题判对错。 */
export function judgeQuestion(q: FinalReviewQuestion, picked: number): boolean {
  return picked >= 0 && picked < q.options.length && picked === q.answer;
}

/** 星级：全对 3 星，≥80% 2 星，≥60% 1 星，否则 0 星。 */
export function starsFor(correct: number, total: number): 0 | 1 | 2 | 3 {
  if (total <= 0) return 0;
  if (correct >= total) return 3;
  const rate = correct / total;
  if (rate >= 0.8) return 2;
  if (rate >= 0.6) return 1;
  return 0;
}

export interface WrongItem {
  question: FinalReviewQuestion;
  picked: number;
}

export interface RunSummary {
  correct: number;
  total: number;
  stars: 0 | 1 | 2 | 3;
  wrong: WrongItem[];
  difficulty: FinalReviewDifficulty;
}

/** 结算：对了几题、几颗星、错题清单（带回当时的选项顺序，便于复盘）。 */
export function summarizeRun(run: FinalReviewRun, picks: number[]): RunSummary {
  let correct = 0;
  const wrong: WrongItem[] = [];
  run.questions.forEach((q, i) => {
    const picked = picks[i] ?? -1;
    if (judgeQuestion(q, picked)) correct += 1;
    else wrong.push({ question: q, picked });
  });
  return {
    correct,
    total: run.questions.length,
    stars: starsFor(correct, run.questions.length),
    wrong,
    difficulty: run.difficulty ?? 'basic',
  };
}

export function toAnswers(run: FinalReviewRun, picks: number[]): FinalReviewAnswer[] {
  return run.questions.map((q, i) => {
    const picked = picks[i] ?? -1;
    return { questionId: q.id, picked, correct: judgeQuestion(q, picked) };
  });
}

export const FINAL_REVIEW_STORAGE_KEY = 'cc:finalReview:v1';

export interface FinalReviewRunRecord {
  date: string;
  levelId: string;
  /** 缺省 = basic（兼容旧记录）。 */
  difficulty?: FinalReviewDifficulty;
  correct: number;
  total: number;
  stars: 0 | 1 | 2 | 3;
}

export interface FinalReviewBest {
  stars: 0 | 1 | 2 | 3;
  correct: number;
  total: number;
  date: string;
}

export interface FinalReviewProgress {
  runs: FinalReviewRunRecord[];
  best: Record<string, FinalReviewBest>;
}
