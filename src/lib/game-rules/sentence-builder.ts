/**
 * 句子小火车（sentence-builder）规则层。
 *
 * 英语语序练习：车头 🚂 后面挂着一节节空车厢，每节车厢只能挂一个词。
 * 孩子看中文提示 + 图，从词卡架上按英语语序把词挂上去；挂错了就废掉一张车票，
 * 挂满整列才能发车（发车才结算「完美」奖励）。
 *
 * 为什么单独做一个「句子」游戏：单词层面的游戏已经有五个（配对、拼读、烘焙…），
 * 但英语真正难的是语序 —— I like cats / I cats like 的差别，单词卡永远练不到。
 * 这里把「整句」当单位，错了不是换一张卡，而是整列重挂。
 *
 * 纯函数，不得引入 React / DOM / Math.random / Date：
 * 服务端要用同一个种子重放判分（见 game-verify.verifySentenceBuilder）。
 */
import { makeRng } from '@/lib/ga-engine';

export interface SentenceItem {
  id: string;
  /** 正确语序，逐词一项；重复词（如两个 the）就是两个独立位置 */
  en: string[];
  zh: string;
  emoji: string;
  level: 1 | 2 | 3;
}

export const SENTENCES: SentenceItem[] = [
  // 学徒：3-4 词
  { id: 's1', en: ['I', 'like', 'cats'], zh: '我喜欢猫', emoji: '🐱', level: 1 },
  { id: 's2', en: ['This', 'is', 'my', 'bag'], zh: '这是我的书包', emoji: '🎒', level: 1 },
  { id: 's3', en: ['She', 'is', 'happy'], zh: '她很开心', emoji: '😊', level: 1 },
  { id: 's4', en: ['We', 'go', 'to', 'school'], zh: '我们去上学', emoji: '🏫', level: 1 },
  { id: 's5', en: ['The', 'cat', 'is', 'black'], zh: '这只猫是黑色的', emoji: '🐈‍⬛', level: 1 },
  { id: 's6', en: ['I', 'have', 'a', 'dog'], zh: '我有一只狗', emoji: '🐕', level: 1 },
  { id: 's7', en: ['He', 'likes', 'apples'], zh: '他喜欢苹果', emoji: '🍎', level: 1 },
  { id: 's8', en: ['It', 'is', 'cold'], zh: '天很冷', emoji: '🥶', level: 1 },
  // 巧匠：5 词
  { id: 's9', en: ['I', 'want', 'to', 'eat', 'rice'], zh: '我想吃米饭', emoji: '🍚', level: 2 },
  {
    id: 's10',
    en: ['My', 'mother', 'is', 'a', 'teacher'],
    zh: '我妈妈是老师',
    emoji: '👩‍🏫',
    level: 2,
  },
  {
    id: 's11',
    en: ['The', 'bird', 'can', 'fly', 'high'],
    zh: '鸟能飞得很高',
    emoji: '🐦',
    level: 2,
  },
  { id: 's12', en: ['We', 'play', 'in', 'the', 'park'], zh: '我们在公园玩', emoji: '🏞️', level: 2 },
  {
    id: 's13',
    en: ['She', 'has', 'two', 'small', 'cats'],
    zh: '她有两只小猫',
    emoji: '🐈',
    level: 2,
  },
  {
    id: 's14',
    en: ['Do', 'you', 'like', 'green', 'tea'],
    zh: '你喜欢绿茶吗',
    emoji: '🍵',
    level: 2,
  },
  {
    id: 's15',
    en: ['There', 'are', 'five', 'red', 'flowers'],
    zh: '有五朵红花',
    emoji: '🌺',
    level: 2,
  },
  { id: 's16', en: ['He', 'is', 'reading', 'a', 'book'], zh: '他在读书', emoji: '📖', level: 2 },
  // 大师：6-8 词
  {
    id: 's17',
    en: ['I', 'like', 'to', 'play', 'with', 'my', 'friends'],
    zh: '我喜欢和朋友一起玩',
    emoji: '👫',
    level: 3,
  },
  {
    id: 's18',
    en: ['The', 'sun', 'rises', 'in', 'the', 'east'],
    zh: '太阳从东边升起',
    emoji: '🌅',
    level: 3,
  },
  {
    id: 's19',
    en: ['My', 'father', 'works', 'in', 'a', 'big', 'hospital'],
    zh: '我爸爸在一家大医院工作',
    emoji: '🏥',
    level: 3,
  },
  {
    id: 's20',
    en: ['Can', 'you', 'help', 'me', 'carry', 'this', 'box'],
    zh: '你能帮我搬这个箱子吗',
    emoji: '📦',
    level: 3,
  },
  {
    id: 's21',
    en: ['We', 'should', 'wash', 'our', 'hands', 'before', 'dinner'],
    zh: '饭前应该洗手',
    emoji: '🧼',
    level: 3,
  },
  {
    id: 's22',
    en: ['There', 'is', 'a', 'small', 'river', 'near', 'our', 'village'],
    zh: '我们村边有一条小河',
    emoji: '🏞️',
    level: 3,
  },
  {
    id: 's23',
    en: ['She', 'wants', 'to', 'be', 'a', 'doctor'],
    zh: '她想当医生',
    emoji: '🩺',
    level: 3,
  },
  {
    id: 's24',
    en: ['The', 'little', 'boy', 'is', 'eating', 'an', 'orange'],
    zh: '小男孩在吃橙子',
    emoji: '🍊',
    level: 3,
  },
  // 故意留一句含重复词（两个 a）：词卡架上要出现两张 a，孩子得用掉两张不同的卡
  {
    id: 's25',
    en: ['There', 'is', 'a', 'cat', 'in', 'a', 'tree'],
    zh: '树上有一只猫',
    emoji: '🌳',
    level: 3,
  },
];

export function sentenceById(id: string): SentenceItem | undefined {
  return SENTENCES.find((s) => s.id === id);
}

export interface TrainLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 一趟要送几列车 */
  goal: number;
  /** 车票（可错次数） */
  tickets: number;
  /** 词卡架上的干扰词个数 */
  decoys: number;
}

export const TRAIN_LEVELS: TrainLevelConfig[] = [
  { name: '学徒', title: '学徒司机', tag: '3-4 词句 · 3 张票', goal: 3, tickets: 3, decoys: 3 },
  { name: '巧匠', title: '巧匠司机', tag: '最长 5 词 · 3 张票', goal: 4, tickets: 3, decoys: 4 },
  { name: '大师', title: '大师司机', tag: '最长 8 词 · 2 张票', goal: 5, tickets: 2, decoys: 5 },
];

export const TRAIN_BASE_SCORE = 14;
export const TRAIN_STREAK_BONUS = 2;
export const TRAIN_PERFECT_BONUS = 10;
export const TRAIN_WIN_TICKET_BONUS = 12;

export function normalizeTrainLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export interface TrainRound {
  sentence: SentenceItem;
  /** 词卡架：正确词 + 干扰词，已打乱 */
  rack: string[];
  /** 中文提示行，故意不含英语拼写 */
  hintLine: string;
}

/**
 * 造一趟车：同一档里挑 goal 句不重复的句子，每句配一个打乱的词卡架。
 *
 * 干扰词只从「同档其它句子」里取，不用随机单词 —— 这样孩子看到的每张卡都是
 * 真词，干扰的是语序而不是认词，难度落在该落的地方。
 */
export function buildTrainRun(seed: number, level?: number): TrainRound[] {
  const lv = normalizeTrainLevel(level);
  const cfg = TRAIN_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(SENTENCES.filter((s) => s.level <= lv));
  const picked = pool.slice(0, Math.min(cfg.goal, pool.length));

  const vocab: string[] = [];
  for (const s of SENTENCES) {
    for (const w of s.en) if (!vocab.includes(w)) vocab.push(w);
  }

  return picked.map((sentence) => {
    const decoyPool = rng.shuffle(vocab.filter((w) => !sentence.en.includes(w)));
    const decoys = decoyPool.slice(0, cfg.decoys);
    const rack = rng.shuffle(sentence.en.concat(decoys));
    return {
      sentence,
      rack,
      hintLine: '这列车要说：' + sentence.zh + ' ' + sentence.emoji + '，把词按语序挂上车厢。',
    };
  });
}
