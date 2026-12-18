/**
 * 笔画装配线（stroke-line）规则层
 *
 * 玩法：字牌工坊接到订单，玩家从零件箱里按笔顺把笔画一条条装进纸格。
 * 装错一笔要拆掉重来（墨水少一格），装完一块字牌挂上墙。
 *
 * 为什么数据放 lib 而不是组件里：服务端 game-verify 要按同一种子重放整局判分，
 * 题库、笔顺、档位必须两端完全一致。
 * 笔画名与笔顺取自《现代汉语通用字笔顺规范》；每字笔画数与 public/hanzi/*.json
 * 的 strokes 数量做过交叉校验（见 stroke-line.test.ts），防止手写笔顺少一笔。
 *
 * 本文件不得引入 React / DOM / Math.random / Date：服务端直接调用。
 */
import { makeRng } from '@/lib/ga-engine';

export type StrokeId =
  | 'heng'
  | 'shu'
  | 'pie'
  | 'dian'
  | 'na'
  | 'ti'
  | 'hengzhe'
  | 'hengpie'
  | 'henggou'
  | 'shugou'
  | 'shuzhe'
  | 'shuwangou'
  | 'shuzhezhegou'
  | 'piedian'
  | 'hengzhegou';

/** 笔画名：零件箱上的标签，也是错笔时的提示文案 */
export const STROKE_NAMES: Record<StrokeId, string> = {
  heng: '横',
  shu: '竖',
  pie: '撇',
  dian: '点',
  na: '捺',
  ti: '提',
  hengzhe: '横折',
  hengpie: '横撇',
  henggou: '横钩',
  shugou: '竖钩',
  shuzhe: '竖折',
  shuwangou: '竖弯钩',
  shuzhezhegou: '竖折折钩',
  piedian: '撇点',
  hengzhegou: '横折钩',
};

export interface StrokeWord {
  /** 字本身，同时当稳定 id 用 */
  char: string;
  pinyin: string;
  /** 笔顺：从第一笔到最后一笔 */
  strokes: StrokeId[];
  /** 1 独体简单字 / 2 五到八画 / 3 九画以上 */
  level: 1 | 2 | 3;
  phrase: string;
}

export const WORDS: StrokeWord[] = [
  // ---- 第一档：独体简单字（两三笔就能装完，用来学「先横后竖」）----
  { char: '十', pinyin: 'shí', strokes: ['heng', 'shu'], level: 1, phrase: '十个' },
  { char: '工', pinyin: 'gōng', strokes: ['heng', 'shu', 'heng'], level: 1, phrase: '工人' },
  { char: '土', pinyin: 'tǔ', strokes: ['heng', 'shu', 'heng'], level: 1, phrase: '泥土' },
  { char: '人', pinyin: 'rén', strokes: ['pie', 'na'], level: 1, phrase: '大人' },
  { char: '大', pinyin: 'dà', strokes: ['heng', 'pie', 'na'], level: 1, phrase: '大小' },
  { char: '上', pinyin: 'shàng', strokes: ['shu', 'heng', 'heng'], level: 1, phrase: '上学' },
  { char: '下', pinyin: 'xià', strokes: ['heng', 'shu', 'dian'], level: 1, phrase: '下雨' },
  { char: '山', pinyin: 'shān', strokes: ['shu', 'shuzhe', 'shu'], level: 1, phrase: '大山' },
  { char: '口', pinyin: 'kǒu', strokes: ['shu', 'hengzhe', 'heng'], level: 1, phrase: '门口' },
  { char: '小', pinyin: 'xiǎo', strokes: ['shugou', 'pie', 'dian'], level: 1, phrase: '小鸟' },
  { char: '木', pinyin: 'mù', strokes: ['heng', 'shu', 'pie', 'na'], level: 1, phrase: '木头' },
  { char: '火', pinyin: 'huǒ', strokes: ['dian', 'pie', 'pie', 'na'], level: 1, phrase: '火车' },
  {
    char: '中',
    pinyin: 'zhōng',
    strokes: ['shu', 'hengzhe', 'heng', 'shu'],
    level: 1,
    phrase: '中间',
  },
  {
    char: '手',
    pinyin: 'shǒu',
    strokes: ['pie', 'heng', 'heng', 'shugou'],
    level: 1,
    phrase: '小手',
  },
  {
    char: '日',
    pinyin: 'rì',
    strokes: ['shu', 'hengzhe', 'heng', 'heng'],
    level: 1,
    phrase: '日子',
  },
  {
    char: '月',
    pinyin: 'yuè',
    strokes: ['pie', 'hengzhegou', 'heng', 'heng'],
    level: 1,
    phrase: '月亮',
  },
  // ---- 第二档：五到八画，开始出现左右结构 ----
  {
    char: '目',
    pinyin: 'mù',
    strokes: ['shu', 'hengzhe', 'heng', 'heng', 'heng'],
    level: 2,
    phrase: '目光',
  },
  {
    char: '田',
    pinyin: 'tián',
    strokes: ['shu', 'hengzhe', 'heng', 'shu', 'heng'],
    level: 2,
    phrase: '田地',
  },
  {
    char: '禾',
    pinyin: 'hé',
    strokes: ['pie', 'heng', 'shu', 'pie', 'na'],
    level: 2,
    phrase: '禾苗',
  },
  {
    char: '本',
    pinyin: 'běn',
    strokes: ['heng', 'shu', 'pie', 'na', 'heng'],
    level: 2,
    phrase: '本子',
  },
  {
    char: '打',
    pinyin: 'dǎ',
    strokes: ['heng', 'shugou', 'ti', 'heng', 'shugou'],
    level: 2,
    phrase: '打球',
  },
  {
    char: '江',
    pinyin: 'jiāng',
    strokes: ['dian', 'dian', 'ti', 'heng', 'shu', 'heng'],
    level: 2,
    phrase: '长江',
  },
  {
    char: '妈',
    pinyin: 'mā',
    strokes: ['piedian', 'pie', 'heng', 'hengzhe', 'shuzhezhegou', 'heng'],
    level: 2,
    phrase: '妈妈',
  },
  {
    char: '好',
    pinyin: 'hǎo',
    strokes: ['piedian', 'pie', 'heng', 'hengpie', 'shugou', 'heng'],
    level: 2,
    phrase: '好吃',
  },
  {
    char: '时',
    pinyin: 'shí',
    strokes: ['shu', 'hengzhe', 'heng', 'heng', 'heng', 'shugou', 'dian'],
    level: 2,
    phrase: '时间',
  },
  {
    char: '花',
    pinyin: 'huā',
    strokes: ['heng', 'shu', 'shu', 'pie', 'shu', 'pie', 'shuwangou'],
    level: 2,
    phrase: '花朵',
  },
  {
    char: '你',
    pinyin: 'nǐ',
    strokes: ['pie', 'shu', 'pie', 'henggou', 'shugou', 'pie', 'dian'],
    level: 2,
    phrase: '你好',
  },
  {
    char: '明',
    pinyin: 'míng',
    strokes: ['shu', 'hengzhe', 'heng', 'heng', 'pie', 'hengzhegou', 'heng', 'heng'],
    level: 2,
    phrase: '明天',
  },
  {
    char: '们',
    pinyin: 'men',
    strokes: ['pie', 'shu', 'dian', 'shu', 'hengzhegou'],
    level: 2,
    phrase: '我们',
  },
  {
    char: '爸',
    pinyin: 'bà',
    strokes: ['pie', 'dian', 'pie', 'na', 'hengzhe', 'shu', 'heng', 'shuwangou'],
    level: 2,
    phrase: '爸爸',
  },
  // ---- 第三档：九画以上，笔画多、顺序容易错 ----
  {
    char: '春',
    pinyin: 'chūn',
    strokes: ['heng', 'heng', 'heng', 'pie', 'na', 'shu', 'hengzhe', 'heng', 'heng'],
    level: 3,
    phrase: '春天',
  },
  {
    char: '草',
    pinyin: 'cǎo',
    strokes: ['heng', 'shu', 'shu', 'shu', 'hengzhe', 'heng', 'heng', 'heng', 'shu'],
    level: 3,
    phrase: '小草',
  },
  {
    char: '雪',
    pinyin: 'xuě',
    strokes: [
      'heng',
      'dian',
      'henggou',
      'shu',
      'dian',
      'dian',
      'dian',
      'dian',
      'hengzhe',
      'heng',
      'heng',
    ],
    level: 3,
    phrase: '下雪',
  },
];

export interface StrokeLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 本局要装完几块字牌 */
  goal: number;
  /** 墨水：装错一笔掉一格，掉光收摊 */
  ink: number;
  /** 零件箱里摆几个零件（含正确的那一笔） */
  parts: number;
}

export const STROKE_LEVELS: StrokeLevelConfig[] = [
  {
    name: '学徒',
    title: '笔画学徒',
    tag: '3 块字牌 · 4 格墨水 · 6 个零件',
    goal: 3,
    ink: 4,
    parts: 6,
  },
  {
    name: '伙计',
    title: '装配伙计',
    tag: '4 块字牌 · 4 格墨水 · 8 个零件',
    goal: 4,
    ink: 4,
    parts: 8,
  },
  {
    name: '店长',
    title: '字牌店长',
    tag: '5 块字牌 · 3 格墨水 · 10 个零件',
    goal: 5,
    ink: 3,
    parts: 10,
  },
];

export const STROKE_BASE_SCORE = 12;
export const STROKE_BONUS_PER_STREAK = 3;
export const STROKE_CLEAN_BONUS = 4;
export const STROKE_WIN_INK_BONUS = 10;

export const CUSTOMERS: { emoji: string; name: string }[] = [
  { emoji: '🧑‍🏭', name: '厂长' },
  { emoji: '👩‍🎨', name: '画家' },
  { emoji: '👦', name: '小男孩' },
  { emoji: '👵', name: '老奶奶' },
  { emoji: '🧑‍🏫', name: '老师' },
  { emoji: '👷', name: '工头' },
  { emoji: '🐼', name: '熊猫馆长' },
  { emoji: '🧑‍🍳', name: '面馆老板' },
];

export interface StrokeRound {
  word: StrokeWord;
  /** 零件箱里这一单的零件（含正确答案，已打乱） */
  parts: StrokeId[];
  customerEmoji: string;
  customerName: string;
  /** 顾客的订单台词，带字与短语，不含笔顺答案 */
  orderLine: string;
}

export function normalizeStrokeLevel(level: number | undefined): 1 | 2 | 3 {
  if (level === 3) return 3;
  if (level === 2) return 2;
  return 1;
}

function pickWordPool(level: 1 | 2 | 3): StrokeWord[] {
  const pool = WORDS.filter((w) => w.level <= level);
  return pool.length ? pool : WORDS.slice(0, 1);
}

/**
 * 这一单零件箱里摆哪些零件：这个字用到的全部笔画（保证任何一步都取得到）
 * + 若干干扰零件。干扰优先取别的字里常见的笔画，让箱子看起来像真的。
 */
function buildParts(rng: ReturnType<typeof makeRng>, word: StrokeWord, count: number): StrokeId[] {
  const picked: StrokeId[] = [];
  for (const s of word.strokes) if (!picked.includes(s)) picked.push(s);
  const all = Object.keys(STROKE_NAMES) as StrokeId[];
  for (const s of rng.shuffle(all)) {
    if (picked.length >= count) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return rng.shuffle(picked);
}

export function buildStrokeRun(seed: number, level: number | undefined): StrokeRound[] {
  const lv = normalizeStrokeLevel(level);
  const cfg = STROKE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(pickWordPool(lv));
  const rounds: StrokeRound[] = [];
  for (let i = 0; i < cfg.goal; i++) {
    const word = pool[i % pool.length];
    const customer = CUSTOMERS[(seed + i * 3) % CUSTOMERS.length];
    const distinct = new Set(word.strokes).size;
    const parts = buildParts(rng, word, Math.max(distinct, Math.min(cfg.parts, 15)));
    rounds.push({
      word,
      parts,
      customerEmoji: customer.emoji,
      customerName: customer.name,
      orderLine:
        customer.name +
        '：要一块「' +
        word.char +
        '」字牌（' +
        word.phrase +
        '），一共 ' +
        String(word.strokes.length) +
        ' 画，读作 ' +
        word.pinyin +
        '。',
    });
  }
  return rounds;
}

/** 订单台上摆的字牌总数（结算文案用） */
export function totalStrokes(rounds: StrokeRound[]): number {
  return rounds.reduce((sum, r) => sum + r.word.strokes.length, 0);
}
