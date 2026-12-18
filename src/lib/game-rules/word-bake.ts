/**
 * 单词烘焙房（word-bake）规则层。
 *
 * 客户点一个单词蛋糕：孩子看着图片，从字母架上取下字母卡，按顺序排进烤盘，
 * 排满了才能送进烤箱。字母放错就烤糊（掉一次机会），整块蛋糕要重排。
 *
 * 纯函数，不得引入 React / DOM / Math.random / Date：服务端要用同一个种子重放判分。
 */
import { makeRng } from '@/lib/ga-engine';

export interface BakeWord {
  id: string;
  word: string;
  emoji: string;
  zh: string;
  level: 1 | 2 | 3;
}

export const WORDS: BakeWord[] = [
  // 三字母（学徒）
  { id: 'cat', word: 'cat', emoji: '🐱', zh: '猫', level: 1 },
  { id: 'dog', word: 'dog', emoji: '🐶', zh: '狗', level: 1 },
  { id: 'sun', word: 'sun', emoji: '☀️', zh: '太阳', level: 1 },
  { id: 'pig', word: 'pig', emoji: '🐷', zh: '猪', level: 1 },
  { id: 'bus', word: 'bus', emoji: '🚌', zh: '公交车', level: 1 },
  { id: 'hat', word: 'hat', emoji: '🎩', zh: '帽子', level: 1 },
  { id: 'bed', word: 'bed', emoji: '🛏️', zh: '床', level: 1 },
  { id: 'cup', word: 'cup', emoji: '🥤', zh: '杯子', level: 1 },
  { id: 'box', word: 'box', emoji: '📦', zh: '箱子', level: 1 },
  { id: 'pen', word: 'pen', emoji: '🖊️', zh: '钢笔', level: 1 },
  { id: 'fox', word: 'fox', emoji: '🦊', zh: '狐狸', level: 1 },
  { id: 'map', word: 'map', emoji: '🗺️', zh: '地图', level: 1 },
  { id: 'bag', word: 'bag', emoji: '🎒', zh: '书包', level: 1 },
  { id: 'jam', word: 'jam', emoji: '🍯', zh: '果酱', level: 1 },
  { id: 'van', word: 'van', emoji: '🚐', zh: '小货车', level: 1 },
  // 四字母（伙计）
  { id: 'fish', word: 'fish', emoji: '🐟', zh: '鱼', level: 2 },
  { id: 'bird', word: 'bird', emoji: '🐦', zh: '鸟', level: 2 },
  { id: 'milk', word: 'milk', emoji: '🥛', zh: '牛奶', level: 2 },
  { id: 'cake', word: 'cake', emoji: '🍰', zh: '蛋糕', level: 2 },
  { id: 'frog', word: 'frog', emoji: '🐸', zh: '青蛙', level: 2 },
  { id: 'tree', word: 'tree', emoji: '🌳', zh: '树', level: 2 },
  { id: 'moon', word: 'moon', emoji: '🌙', zh: '月亮', level: 2 },
  { id: 'star', word: 'star', emoji: '⭐', zh: '星星', level: 2 },
  { id: 'hand', word: 'hand', emoji: '✋', zh: '手', level: 2 },
  { id: 'book', word: 'book', emoji: '📖', zh: '书', level: 2 },
  { id: 'sock', word: 'sock', emoji: '🧦', zh: '袜子', level: 2 },
  { id: 'duck', word: 'duck', emoji: '🦆', zh: '鸭子', level: 2 },
  { id: 'rice', word: 'rice', emoji: '🍚', zh: '米饭', level: 2 },
  { id: 'kite', word: 'kite', emoji: '🪁', zh: '风筝', level: 2 },
  { id: 'ball', word: 'ball', emoji: '⚽', zh: '球', level: 2 },
  { id: 'ship', word: 'ship', emoji: '🚢', zh: '轮船', level: 2 },
  { id: 'door', word: 'door', emoji: '🚪', zh: '门', level: 2 },
  { id: 'king', word: 'king', emoji: '🤴', zh: '国王', level: 2 },
  // 五到六字母（店长）
  { id: 'apple', word: 'apple', emoji: '🍎', zh: '苹果', level: 3 },
  { id: 'bread', word: 'bread', emoji: '🍞', zh: '面包', level: 3 },
  { id: 'water', word: 'water', emoji: '💧', zh: '水', level: 3 },
  { id: 'house', word: 'house', emoji: '🏠', zh: '房子', level: 3 },
  { id: 'mouse', word: 'mouse', emoji: '🐭', zh: '老鼠', level: 3 },
  { id: 'train', word: 'train', emoji: '🚂', zh: '火车', level: 3 },
  { id: 'snake', word: 'snake', emoji: '🐍', zh: '蛇', level: 3 },
  { id: 'cloud', word: 'cloud', emoji: '☁️', zh: '云', level: 3 },
  { id: 'chair', word: 'chair', emoji: '🪑', zh: '椅子', level: 3 },
  { id: 'sheep', word: 'sheep', emoji: '🐑', zh: '绵羊', level: 3 },
  { id: 'plane', word: 'plane', emoji: '✈️', zh: '飞机', level: 3 },
  { id: 'juice', word: 'juice', emoji: '🧃', zh: '果汁', level: 3 },
  { id: 'candy', word: 'candy', emoji: '🍬', zh: '糖果', level: 3 },
  { id: 'happy', word: 'happy', emoji: '😊', zh: '开心', level: 3 },
  { id: 'tiger', word: 'tiger', emoji: '🐯', zh: '老虎', level: 3 },
  { id: 'panda', word: 'panda', emoji: '🐼', zh: '熊猫', level: 3 },
];

export function wordById(id: string): BakeWord | undefined {
  return WORDS.find((w) => w.id === id);
}

export interface BakeLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 这一批要烤几个单词 */
  goal: number;
  /** 能烤糊几次 */
  burns: number;
  /** 字母架上摆几块字母卡 */
  tiles: number;
}

export const BAKE_LEVELS: BakeLevelConfig[] = [
  {
    name: '学徒',
    title: '烘焙学徒',
    tag: '3 个单词 · 3 次烤糊 · 6 块字母卡',
    goal: 3,
    burns: 3,
    tiles: 6,
  },
  {
    name: '伙计',
    title: '烘焙伙计',
    tag: '4 个单词 · 3 次烤糊 · 8 块字母卡',
    goal: 4,
    burns: 3,
    tiles: 8,
  },
  {
    name: '店长',
    title: '烘焙店长',
    tag: '5 个单词 · 2 次烤糊 · 10 块字母卡',
    goal: 5,
    burns: 2,
    tiles: 10,
  },
];

export const BAKE_BASE_SCORE = 12;
export const BAKE_STREAK_BONUS = 2;
/** 一个单词一块字母都没放错 */
export const BAKE_PERFECT_BONUS = 8;
/** 收摊时每剩一次没烤糊的机会 */
export const BAKE_WIN_BURN_BONUS = 10;

export interface BakeRound {
  word: BakeWord;
  /** 字母架上的字母卡（含干扰字母），下标就是动作参数 */
  tray: string[];
  /** 顾客的点单台词 */
  orderLine: string;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

export function normalizeBakeLevel(level?: number): 1 | 2 | 3 {
  if (level === 3) return 3;
  if (level === 2) return 2;
  return 1;
}

/** 按种子出一批单词，字母架的干扰字母也从同一条随机流里取。 */
export function buildBakeRun(seed: number, level?: number): BakeRound[] {
  const lv = normalizeBakeLevel(level);
  const cfg = BAKE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(WORDS.filter((w) => w.level <= lv));
  const picked = pool.slice(0, Math.min(cfg.goal, pool.length));
  return picked.map((word) => {
    const letters = word.word.split('');
    const need = Math.max(0, cfg.tiles - letters.length);
    const extras: string[] = [];
    const spare = rng.shuffle(ALPHABET.filter((c) => !letters.includes(c)));
    for (let i = 0; i < need && i < spare.length; i += 1) extras.push(spare[i]);
    const tray = rng.shuffle(letters.concat(extras));
    return {
      word,
      tray,
      orderLine: '顾客要一块「' + word.zh + '」' + word.emoji + ' 蛋糕，听一听，把它拼出来。',
    };
  });
}
