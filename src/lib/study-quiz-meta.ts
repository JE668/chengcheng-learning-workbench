/**
 * 学习模块闯关的「服务端判分」模块清单与题面描述符（客户端可安全引用，不含题库/答案）。
 *
 * 设计参考 Game-Anything：规则（出题、对错、星级）全部在服务端纯函数里，
 * 客户端只拿题面描述符（QuizPromptSpec）渲染视图，作答只上报选项。
 */

export type QuizSubjectKey = 'chinese' | 'math' | 'english';
export type QuizSubjectLabel = '语文' | '数学' | '英语';

export interface ServerQuizModule {
  subject: QuizSubjectKey;
  subjectLabel: QuizSubjectLabel;
  /** 默认一轮题量 */
  roundSize: number;
  /** 可选变体（如古诗乐园「诗中有画」/「飞花令」共用 poem-fun）→ 各自轮长 */
  variants?: Record<string, { roundSize: number }>;
}

export const SERVER_QUIZ_MODULES: Record<string, ServerQuizModule> = {
  // 语文
  'word-form': { subject: 'chinese', subjectLabel: '语文', roundSize: 8 },
  'pinyin-blend': { subject: 'chinese', subjectLabel: '语文', roundSize: 8 },
  reading: { subject: 'chinese', subjectLabel: '语文', roundSize: 8 },
  antonyms: { subject: 'chinese', subjectLabel: '语文', roundSize: 8 },
  proverbs: { subject: 'chinese', subjectLabel: '语文', roundSize: 5 },
  quantifiers: { subject: 'chinese', subjectLabel: '语文', roundSize: 8 },
  riddles: { subject: 'chinese', subjectLabel: '语文', roundSize: 6 },
  'poem-fun': {
    subject: 'chinese',
    subjectLabel: '语文',
    roundSize: 6,
    variants: { picture: { roundSize: 6 }, feihua: { roundSize: 8 }, order: { roundSize: 6 } },
  },
  // 数学
  'word-problem': { subject: 'math', subjectLabel: '数学', roundSize: 8 },
  ordinal: { subject: 'math', subjectLabel: '数学', roundSize: 8 },
  'clock-half': { subject: 'math', subjectLabel: '数学', roundSize: 6 },
  'compare-more': { subject: 'math', subjectLabel: '数学', roundSize: 8 },
  calendar: { subject: 'math', subjectLabel: '数学', roundSize: 8 },
  'mult-table': { subject: 'math', subjectLabel: '数学', roundSize: 10 },
  // 英语
  phonics: { subject: 'english', subjectLabel: '英语', roundSize: 8 },
  sentences: { subject: 'english', subjectLabel: '英语', roundSize: 8 },
  'en-listen-pic': { subject: 'english', subjectLabel: '英语', roundSize: 8 },
  'en-initial': { subject: 'english', subjectLabel: '英语', roundSize: 8 },
};

/**
 * 旧版 POST /api/module-progress 仍允许自报星级的模块。
 * 2026-12-18：古诗乐园「诗句排序」也迁到服务端判分（poem-fun 的 order 变体），
 * 至此 18 个闯关模块全部由服务端算星，这份白名单留空 —— 保留常量是为了
 * 端点与测试的语义稳定，将来真有例外再往里加。
 */
export const LEGACY_SELF_REPORT_QUIZ_MODULES: readonly string[] = [];

export function isServerScoredQuizModule(moduleKey: string | null | undefined): boolean {
  return !!moduleKey && Object.prototype.hasOwnProperty.call(SERVER_QUIZ_MODULES, moduleKey);
}

/** 该模块是否仍允许旧版客户端自报星级 */
export function allowsLegacySelfReport(moduleKey: string): boolean {
  if (!isServerScoredQuizModule(moduleKey)) return true;
  return LEGACY_SELF_REPORT_QUIZ_MODULES.includes(moduleKey);
}

/** 取某模块+变体的轮长；未知变体回退默认，未知模块返回 null。 */
export function resolveQuizRoundSize(moduleKey: string, variant?: string): number | null {
  const mod = SERVER_QUIZ_MODULES[moduleKey];
  if (!mod) return null;
  if (variant && mod.variants?.[variant]) return mod.variants[variant].roundSize;
  return mod.roundSize;
}

/** 规范化变体名：未提供时 → 'default'；poem-fun 缺变体时 → 'picture'。 */
export function normalizeQuizVariant(moduleKey: string, variant?: string | null): string {
  const mod = SERVER_QUIZ_MODULES[moduleKey];
  if (!mod) return '';
  const v = typeof variant === 'string' && variant ? variant : '';
  if (mod.variants) {
    if (v && mod.variants[v]) return v;
    return Object.keys(mod.variants)[0];
  }
  return v || 'default';
}

/** 题面描述符：可 JSON 序列化，QuizPromptView 负责渲染成原有 JSX。 */
export type QuizPromptSpec =
  | { t: 'text'; text: string; sub?: string }
  | { t: 'wordForm'; char: string; chapter?: number | string; unit?: string }
  | { t: 'phonics'; sound: string }
  | { t: 'sentenceBlank'; before: string; after: string }
  | { t: 'ordinal'; row: string[]; question: string }
  | { t: 'clock'; hour: number }
  | { t: 'compare'; a: string; b: string }
  | { t: 'proverb'; first: string; hint: string }
  | { t: 'antonym'; emojiA: string; a: string }
  | { t: 'quantifier'; emoji: string; item: string }
  | { t: 'riddle'; riddle: string; hint: string }
  | { t: 'poemPicture'; hint: string }
  | { t: 'poemOrder'; title: string; author: string; placed: string[] }
  | { t: 'feihua'; kw: string }
  | { t: 'pinyinBlend'; sheng: string; yun: string }
  | { t: 'reading'; passage: string; emoji: string; question: string };

/** 发给客户端的题目（不含 answer）。 */
export interface PublicQuizQuestion {
  prompt: QuizPromptSpec;
  speak?: string;
  speakEn?: string;
  options: string[];
  kind: string;
  chapter?: string;
}

/** 服务端快照里的完整题目（含 answer，只留服务端）。 */
export interface BankQuizQuestion extends PublicQuizQuestion {
  answer: string;
}

export interface QuizRunStartResponse {
  ok: true;
  runId: string;
  seed: number;
  moduleKey: string;
  variant: string;
  roundSize: number;
  items: PublicQuizQuestion[];
}

export interface QuizProgressSnapshot {
  subject: string;
  moduleKey: string;
  stars: number;
  best: number;
  rounds: number;
  lastPlayed: number;
}

export interface QuizAnswerResponse {
  ok: true;
  recorded: boolean;
  correct: boolean;
  /** 服务端判定后回传的正确选项（用于高亮与错题记录） */
  answer: string;
  right: number;
  attempts: number;
  answered: number;
  currentIndex: number;
  done: boolean;
  stars: number;
  accuracy: number;
  progress: QuizProgressSnapshot | null;
}

export type QuizAnswerOutcome =
  | { kind: 'not_found' }
  | { kind: 'settled' }
  | { kind: 'bad_order'; currentIndex: number }
  | { kind: 'bad_option' }
  | ({ kind: 'ok' } & Omit<QuizAnswerResponse, 'ok'>);

/** 服务端算星：答对题数/作答次数 ≥ 90% → 3 星，≥ 70% → 2 星，否则 1 星。 */
export function starsForRound(right: number, attempts: number): 1 | 2 | 3 {
  const acc = attempts > 0 ? right / attempts : 0;
  if (acc >= 0.9) return 3;
  if (acc >= 0.7) return 2;
  return 1;
}

export function quizAccuracyPct(right: number, attempts: number): number {
  return attempts > 0 ? Math.round((right / attempts) * 100) : 0;
}
