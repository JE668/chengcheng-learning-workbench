/**
 * hanzi-signshop「识字招牌铺」的纯规则层（客户端组件与服务端重放校验共用）。
 *
 * 玩法骨架参考 Game-Anything 的 order-rush 商店模拟（games/hanzi）：
 * 顾客排队来订招牌 → 左边「管意思」的偏旁 + 右边「管读音」的部件 → 刷墨挂牌。
 * 知识点取自部编版一年级语文：青/马/也/丁/包/巴 等形声字家族（一下《小青蛙》等）。
 *
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

export interface LeftPart {
  id: string;
  glyph: string;
  name: string;
  meaning: string;
  hint: string;
}

export interface RightPart {
  id: string;
  glyph: string;
  pin: string;
}

export interface SignWord {
  id: string;
  char: string;
  pinyin: string;
  left: string;
  right: string;
  level: 1 | 2 | 3;
  phrase: string;
  customerEmoji: string;
  customerName: string;
  orderLine: string;
}

export interface HanziLevelConfig {
  name: string;
  title: string;
  tag: string;
  goal: number;
  lanterns: number;
  patienceMs: number;
  leftChoices: number;
  rightChoices: number;
}

export const HANZI_LEVELS: HanziLevelConfig[] = [
  {
    name: '学徒',
    title: '学徒出摊',
    tag: '6 块招牌 · 4 盏灯笼 · 2 选 1',
    goal: 6,
    lanterns: 4,
    patienceMs: 20000,
    leftChoices: 3,
    rightChoices: 2,
  },
  {
    name: '伙计',
    title: '伙计当家',
    tag: '8 块招牌 · 4 盏灯笼 · 3 选 1',
    goal: 8,
    lanterns: 4,
    patienceMs: 16000,
    leftChoices: 4,
    rightChoices: 3,
  },
  {
    name: '掌柜',
    title: '掌柜压阵',
    tag: '10 块招牌 · 3 盏灯笼 · 3 选 1',
    goal: 10,
    lanterns: 3,
    patienceMs: 13000,
    leftChoices: 4,
    rightChoices: 3,
  },
];

export const HANZI_BASE_SCORE = 12;
export const HANZI_BONUS_PER_STREAK = 3;
export const HANZI_WIN_LANTERN_BONUS = 10;

export const LEFT_PARTS: LeftPart[] = [
  { id: 'water', glyph: '氵', name: '三点水', meaning: '水', hint: '和水有关' },
  { id: 'sun', glyph: '日', name: '日字旁', meaning: '太阳', hint: '和太阳有关' },
  { id: 'eye', glyph: '目', name: '目字旁', meaning: '眼睛', hint: '和眼睛有关' },
  { id: 'speech', glyph: '讠', name: '言字旁', meaning: '说话', hint: '和说话有关' },
  { id: 'heart', glyph: '忄', name: '竖心旁', meaning: '心情', hint: '和心情有关' },
  { id: 'woman', glyph: '女', name: '女字旁', meaning: '女生', hint: '和女生有关' },
  { id: 'mouth', glyph: '口', name: '口字旁', meaning: '嘴巴', hint: '和嘴巴有关' },
  { id: 'insect', glyph: '虫', name: '虫字旁', meaning: '小虫', hint: '和小虫有关' },
  { id: 'person', glyph: '亻', name: '单人旁', meaning: '人', hint: '和人有关' },
  { id: 'earth', glyph: '土', name: '提土旁', meaning: '泥土', hint: '和泥土有关' },
  { id: 'fire', glyph: '火', name: '火字旁', meaning: '火', hint: '和火有关' },
  { id: 'hand', glyph: '扌', name: '提手旁', meaning: '手', hint: '和手有关' },
  { id: 'metal', glyph: '钅', name: '金字旁', meaning: '金属', hint: '和金属有关' },
  { id: 'foot', glyph: '足', name: '足字旁', meaning: '脚', hint: '和脚有关' },
  { id: 'food', glyph: '饣', name: '食字旁', meaning: '食物', hint: '和食物有关' },
  { id: 'father', glyph: '父', name: '父字头', meaning: '爸爸', hint: '和爸爸有关' },
  { id: 'claw', glyph: '爪', name: '爪字头', meaning: '爪子', hint: '和爪子有关' },
];

export const RIGHT_PARTS: RightPart[] = [
  { id: 'qing', glyph: '青', pin: 'qīng' },
  { id: 'ma', glyph: '马', pin: 'mǎ' },
  { id: 'ye', glyph: '也', pin: 'yě' },
  { id: 'ding', glyph: '丁', pin: 'dīng' },
  { id: 'bao', glyph: '包', pin: 'bāo' },
  { id: 'ba', glyph: '巴', pin: 'bā' },
];

const LEFT_MAP: Record<string, LeftPart> = Object.fromEntries(LEFT_PARTS.map((p) => [p.id, p]));
const RIGHT_MAP: Record<string, RightPart> = Object.fromEntries(RIGHT_PARTS.map((p) => [p.id, p]));

export function leftPart(id: string): LeftPart | undefined {
  return LEFT_MAP[id];
}

export function rightPart(id: string): RightPart | undefined {
  return RIGHT_MAP[id];
}

export const WORDS: SignWord[] = [
  // 一年级下册《小青蛙》形声字：青 → 清 晴 睛 请 情 蜻
  {
    id: 'qing-water',
    char: '清',
    pinyin: 'qīng',
    left: 'water',
    right: 'qing',
    level: 1,
    phrase: '河水清清',
    customerEmoji: '🦌',
    customerName: '小鹿茶铺',
    orderLine: '河水清清，来一块「清」字招牌！',
  },
  {
    id: 'qing-sun',
    char: '晴',
    pinyin: 'qíng',
    left: 'sun',
    right: 'qing',
    level: 1,
    phrase: '天气晴朗',
    customerEmoji: '🐰',
    customerName: '小兔晴天摊',
    orderLine: '天气晴朗，快挂一块「晴」字招牌！',
  },
  {
    id: 'qing-eye',
    char: '睛',
    pinyin: 'jīng',
    left: 'eye',
    right: 'qing',
    level: 1,
    phrase: '明亮的眼睛',
    customerEmoji: '🦉',
    customerName: '猫头鹰书屋',
    orderLine: '眼睛亮亮，来做一块「睛」字招牌！',
  },
  {
    id: 'qing-speech',
    char: '请',
    pinyin: 'qǐng',
    left: 'speech',
    right: 'qing',
    level: 1,
    phrase: '请人帮忙',
    customerEmoji: '🐻',
    customerName: '小熊点心铺',
    orderLine: '客人来了先说「请」，招牌就做它！',
  },
  {
    id: 'qing-heart',
    char: '情',
    pinyin: 'qíng',
    left: 'heart',
    right: 'qing',
    level: 1,
    phrase: '美好的心情',
    customerEmoji: '🦊',
    customerName: '小狐狸花店',
    orderLine: '今天心情真好，来一块「情」字招牌！',
  },
  {
    id: 'ma-woman',
    char: '妈',
    pinyin: 'mā',
    left: 'woman',
    right: 'ma',
    level: 1,
    phrase: '妈妈',
    customerEmoji: '🐑',
    customerName: '小羊礼物店',
    orderLine: '送给妈妈的花，配上「妈」字招牌！',
  },
  {
    id: 'ma-mouth',
    char: '吗',
    pinyin: 'ma',
    left: 'mouth',
    right: 'ma',
    level: 1,
    phrase: '好吗？',
    customerEmoji: '🐶',
    customerName: '小狗杂货铺',
    orderLine: '挂一块「吗」字招牌，可以吗？',
  },
  {
    id: 'ma-insect',
    char: '蚂',
    pinyin: 'mǎ',
    left: 'insect',
    right: 'ma',
    level: 1,
    phrase: '小蚂蚁',
    customerEmoji: '🐜',
    customerName: '蚂蚁小队',
    orderLine: '蚂蚁小队来啦，快做「蚂」字招牌！',
  },

  // 伙计：虫 + 青 → 蜻；也 / 丁 家族
  {
    id: 'qing-insect',
    char: '蜻',
    pinyin: 'qīng',
    left: 'insect',
    right: 'qing',
    level: 2,
    phrase: '蜻蜓',
    customerEmoji: '🐸',
    customerName: '小青蛙池塘',
    orderLine: '蜻蜓飞过池塘，来一块「蜻」字招牌！',
  },
  {
    id: 'ye-person',
    char: '他',
    pinyin: 'tā',
    left: 'person',
    right: 'ye',
    level: 2,
    phrase: '男生他',
    customerEmoji: '🐵',
    customerName: '小猴书屋',
    orderLine: '男生的「他」，做一块招牌吧！',
  },
  {
    id: 'ye-woman',
    char: '她',
    pinyin: 'tā',
    left: 'woman',
    right: 'ye',
    level: 2,
    phrase: '女生她',
    customerEmoji: '🐱',
    customerName: '小猫裁缝铺',
    orderLine: '女生的「她」，来一块招牌！',
  },
  {
    id: 'ye-earth',
    char: '地',
    pinyin: 'dì',
    left: 'earth',
    right: 'ye',
    level: 2,
    phrase: '种地',
    customerEmoji: '🐘',
    customerName: '小象菜园',
    orderLine: '种地要到田里去，挂一块「地」字招牌！',
  },
  {
    id: 'ye-water',
    char: '池',
    pinyin: 'chí',
    left: 'water',
    right: 'ye',
    level: 2,
    phrase: '小池塘',
    customerEmoji: '🐟',
    customerName: '小鱼池塘',
    orderLine: '小池塘边，挂一块「池」字招牌！',
  },
  {
    id: 'ding-fire',
    char: '灯',
    pinyin: 'dēng',
    left: 'fire',
    right: 'ding',
    level: 2,
    phrase: '台灯',
    customerEmoji: '🐰',
    customerName: '小兔灯笼铺',
    orderLine: '晚上点灯亮堂堂，做一块「灯」字招牌！',
  },
  {
    id: 'ding-hand',
    char: '打',
    pinyin: 'dǎ',
    left: 'hand',
    right: 'ding',
    level: 2,
    phrase: '拍打',
    customerEmoji: '🐻',
    customerName: '小熊木工铺',
    orderLine: '拍打灰尘要用手，来一块「打」字招牌！',
  },
  {
    id: 'ding-eye',
    char: '盯',
    pinyin: 'dīng',
    left: 'eye',
    right: 'ding',
    level: 2,
    phrase: '盯着看',
    customerEmoji: '🦉',
    customerName: '猫头鹰瞭望台',
    orderLine: '盯着看，别眨眼，做一块「盯」字招牌！',
  },
  {
    id: 'ding-metal',
    char: '钉',
    pinyin: 'dīng',
    left: 'metal',
    right: 'ding',
    level: 2,
    phrase: '钉子',
    customerEmoji: '🐿️',
    customerName: '小松鼠铁匠铺',
    orderLine: '钉子钉得牢又牢，来一块「钉」字招牌！',
  },

  // 掌柜：包 / 巴 家族
  {
    id: 'bao-foot',
    char: '跑',
    pinyin: 'pǎo',
    left: 'foot',
    right: 'bao',
    level: 3,
    phrase: '奔跑',
    customerEmoji: '🐆',
    customerName: '小豹运动场',
    orderLine: '跑起步来快如风，做一块「跑」字招牌！',
  },
  {
    id: 'bao-water',
    char: '泡',
    pinyin: 'pào',
    left: 'water',
    right: 'bao',
    level: 3,
    phrase: '泡泡',
    customerEmoji: '🦆',
    customerName: '小鸭澡堂',
    orderLine: '泡泡水里转圈圈，来一块「泡」字招牌！',
  },
  {
    id: 'bao-fire',
    char: '炮',
    pinyin: 'pào',
    left: 'fire',
    right: 'bao',
    level: 3,
    phrase: '鞭炮',
    customerEmoji: '🐯',
    customerName: '小虎鞭炮摊',
    orderLine: '鞭炮噼啪响，挂一块「炮」字招牌！',
  },
  {
    id: 'bao-hand',
    char: '抱',
    pinyin: 'bào',
    left: 'hand',
    right: 'bao',
    level: 3,
    phrase: '拥抱',
    customerEmoji: '🐑',
    customerName: '小羊拥抱屋',
    orderLine: '给你一个大大的「抱」，做块招牌吧！',
  },
  {
    id: 'bao-food',
    char: '饱',
    pinyin: 'bǎo',
    left: 'food',
    right: 'bao',
    level: 3,
    phrase: '吃饱',
    customerEmoji: '🐼',
    customerName: '熊猫面馆',
    orderLine: '吃饱肚子不饿啦，来一块「饱」字招牌！',
  },
  {
    id: 'ba-hand',
    char: '把',
    pinyin: 'bǎ',
    left: 'hand',
    right: 'ba',
    level: 3,
    phrase: '一把伞',
    customerEmoji: '🐮',
    customerName: '小牛雨具店',
    orderLine: '一把伞来遮雨，做一块「把」字招牌！',
  },
  {
    id: 'ba-father',
    char: '爸',
    pinyin: 'bà',
    left: 'father',
    right: 'ba',
    level: 3,
    phrase: '爸爸',
    customerEmoji: '🐱',
    customerName: '小猫花店',
    orderLine: '送给最棒的爸爸，来一块「爸」字招牌！',
  },
  {
    id: 'ba-mouth',
    char: '吧',
    pinyin: 'bā',
    left: 'mouth',
    right: 'ba',
    level: 3,
    phrase: '好吧',
    customerEmoji: '🐶',
    customerName: '小狗茶馆',
    orderLine: '好吧，那就挂一块「吧」字招牌！',
  },
  {
    id: 'ba-claw',
    char: '爬',
    pinyin: 'pá',
    left: 'claw',
    right: 'ba',
    level: 3,
    phrase: '爬山坡',
    customerEmoji: '🐒',
    customerName: '小猴登山队',
    orderLine: '爬山坡看风景，挂一块「爬」字招牌！',
  },
];

export interface ShopRound {
  word: SignWord;
  leftOptions: LeftPart[];
  rightOptions: RightPart[];
}

export function normalizeHanziLevel(level: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n) || n < 1) return 1;
  return (n > 3 ? 3 : n) as 1 | 2 | 3;
}

/**
 * 按种子生成一局订单：先定顾客顺序，再给每位顾客配小货架选项。
 * 选项里始终包含正确答案，且不会出现重复项；同一 seed + level 在任何端得到同一盘。
 */
export function buildShopRun(seed: number, level: number, focus?: string): ShopRound[] {
  const lv = normalizeHanziLevel(level);
  const cfg = HANZI_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = WORDS.filter((w) => w.level <= lv);
  const sequence: SignWord[] = [];
  let guard = 0;
  while (sequence.length < cfg.goal && guard < cfg.goal * 40) {
    guard += 1;
    const next = rng.pick(pool);
    if (sequence.length > 0 && sequence[sequence.length - 1].id === next.id) continue;
    sequence.push(next);
  }
  while (sequence.length < cfg.goal) sequence.push(pool[sequence.length % pool.length]);

  const poolLeftIds = Array.from(new Set(pool.map((w) => w.left)));
  const poolRightIds = Array.from(new Set(pool.map((w) => w.right)));

  const rounds: ShopRound[] = sequence.map((word) => {
    const correctLeft = LEFT_MAP[word.left];
    const correctRight = RIGHT_MAP[word.right];

    // 偏旁干扰项：优先同音家族的兄弟偏旁（清晴睛请情…），再补其它偏旁。
    const sameFamily = Array.from(
      new Set(pool.filter((w) => w.right === word.right && w.left !== word.left).map((w) => w.left))
    );
    const otherLefts = poolLeftIds.filter((id) => id !== word.left && !sameFamily.includes(id));
    const leftDistractors: LeftPart[] = [];
    for (const id of [...rng.shuffle(sameFamily), ...rng.shuffle(otherLefts)]) {
      if (leftDistractors.length >= cfg.leftChoices - 1) break;
      const part = LEFT_MAP[id];
      if (part && !leftDistractors.some((x) => x.id === part.id)) leftDistractors.push(part);
    }

    const rightDistractors: RightPart[] = [];
    for (const id of rng.shuffle(poolRightIds.filter((id) => id !== word.right))) {
      if (rightDistractors.length >= cfg.rightChoices - 1) break;
      const part = RIGHT_MAP[id];
      if (part) rightDistractors.push(part);
    }

    return {
      word,
      leftOptions: rng.shuffle([correctLeft, ...leftDistractors]),
      rightOptions: rng.shuffle([correctRight, ...rightDistractors]),
    };
  });
  return focusFirst(rounds, focus ?? '', (r) => radicalTag(r.word));
}

/** 复盘用题型标签：这一单考的是哪个偏旁（左件管意思）。 */
export function radicalTag(word: SignWord): string {
  return leftPart(word.left)?.name ?? '偏旁';
}
