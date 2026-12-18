/**
 * word-match 的纯规则层：听音取词牌（Word Rack）。
 *
 * 玩法：词牌架上摊着一排中文字牌，孩子听一句英文，把意思对的那块牌
 * 挂到订单夹上。挂错一块就掉一次牌（机会 -1），同一个词可以再挂。
 *
 * ⚠️ 纯函数 / 常量，禁止 React / DOM / 副作用 —— 服务端重放会直接调用。
 */
import { makeRng } from '@/lib/ga-engine';

export type Rng = ReturnType<typeof makeRng>;

export interface WordEntry {
  id: string;
  en: string;
  zh: string;
  emoji: string;
}

const WORDS: WordEntry[] = [
  { id: 'apple', en: 'apple', zh: '苹果', emoji: '🍎' },
  { id: 'cat', en: 'cat', zh: '小猫', emoji: '🐱' },
  { id: 'dog', en: 'dog', zh: '小狗', emoji: '🐶' },
  { id: 'sun', en: 'sun', zh: '太阳', emoji: '☀️' },
  { id: 'moon', en: 'moon', zh: '月亮', emoji: '🌙' },
  { id: 'book', en: 'book', zh: '书本', emoji: '📖' },
  { id: 'water', en: 'water', zh: '清水', emoji: '💧' },
  { id: 'bird', en: 'bird', zh: '小鸟', emoji: '🐦' },
  { id: 'fish', en: 'fish', zh: '小鱼', emoji: '🐟' },
  { id: 'star', en: 'star', zh: '星星', emoji: '⭐' },
  { id: 'ball', en: 'ball', zh: '皮球', emoji: '⚽' },
  { id: 'tree', en: 'tree', zh: '大树', emoji: '🌳' },
  { id: 'car', en: 'car', zh: '汽车', emoji: '🚗' },
  { id: 'red', en: 'red', zh: '红色', emoji: '🔴' },
  { id: 'happy', en: 'happy', zh: '开心', emoji: '😊' },
  { id: 'milk', en: 'milk', zh: '牛奶', emoji: '🥛' },
  { id: 'cake', en: 'cake', zh: '蛋糕', emoji: '🍰' },
  { id: 'train', en: 'train', zh: '火车', emoji: '🚂' },
  { id: 'house', en: 'house', zh: '房子', emoji: '🏠' },
  { id: 'flower', en: 'flower', zh: '花朵', emoji: '🌸' },
  { id: 'rain', en: 'rain', zh: '下雨', emoji: '🌧️' },
  { id: 'rice', en: 'rice', zh: '米饭', emoji: '🍚' },
  { id: 'egg', en: 'egg', zh: '鸡蛋', emoji: '🥚' },
  { id: 'hand', en: 'hand', zh: '小手', emoji: '✋' },
];

export interface MatchLevel {
  name: string;
  title: string;
  tag: string;
  /** 一局要挂几块词牌 */
  goal: number;
  /** 能掉几次牌 */
  misses: number;
  /** 每单架子上摆几块牌 */
  options: number;
}

export const MATCH_LEVELS: MatchLevel[] = [
  {
    name: '学徒',
    title: '学徒词牌架',
    tag: '8 个词 · 4 块牌 · 4 次掉牌',
    goal: 8,
    misses: 4,
    options: 4,
  },
  {
    name: '伙计',
    title: '伙计词牌架',
    tag: '10 个词 · 5 块牌 · 3 次掉牌',
    goal: 10,
    misses: 3,
    options: 5,
  },
  {
    name: '店长',
    title: '店长词牌架',
    tag: '12 个词 · 6 块牌 · 3 次掉牌',
    goal: 12,
    misses: 3,
    options: 6,
  },
];

export const MATCH_BASE_SCORE = 12;
export const MATCH_STREAK_BONUS = 2;
export const MATCH_PERFECT_BONUS = 8;
export const MATCH_WIN_MISS_BONUS = 10;
export const MAX_MATCH_ACTIONS = 200;

export function normalizeMatchLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function matchLevelConfig(level?: number): MatchLevel {
  return MATCH_LEVELS[normalizeMatchLevel(level) - 1];
}

export interface CardOption {
  id: number;
  zh: string;
}

export interface MatchRound {
  id: string;
  entry: WordEntry;
  /** 架子上的中文字牌（下标就是作答事件里的 idx） */
  cards: CardOption[];
  /** 正确那块牌在 cards 里的下标 */
  answer: number;
  orderLine: string;
}

export function buildMatchRun(seed: number, level?: number): MatchRound[] {
  const lv = normalizeMatchLevel(level);
  const cfg = MATCH_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const picked = rng.shuffle(WORDS).slice(0, cfg.goal);
  return picked.map((entry, i) => {
    // 干扰项从同一张词表里取，保证和答案同难度、词义不重复
    const distractors = rng
      .shuffle(WORDS.filter((w) => w.zh !== entry.zh))
      .slice(0, cfg.options - 1)
      .map((w) => w.zh);
    const cards = rng.shuffle([entry.zh, ...distractors]).map((zh, k) => ({ id: k, zh }));
    return {
      id: entry.id + ':' + i,
      entry,
      cards,
      answer: cards.findIndex((c) => c.zh === entry.zh),
      orderLine: '第 ' + (i + 1) + ' 单：听一听这句英文，取下意思对的中文词牌。',
    };
  });
}

/** 全部词表（供测试检查 id / 中文 / emoji 唯一）。 */
export const MATCH_WORDS: WordEntry[] = WORDS;
