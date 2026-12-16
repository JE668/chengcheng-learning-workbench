/**
 * pinyin-eliminate 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
const POOLS: Record<number, string[]> = {
  1: ['bā', 'mā', 'tā', 'dà', 'xiǎo', 'rén', 'kǒu', 'shǒu', 'mù', 'rì', 'yuè', 'shuǐ'],
  2: [
    'bā',
    'mā',
    'tā',
    'dà',
    'xiǎo',
    'rén',
    'kǒu',
    'shǒu',
    'mù',
    'rì',
    'yuè',
    'shuǐ',
    'pā',
    'fā',
    'lái',
    'hǎo',
    'shàng',
    'xià',
    'shān',
    'huǒ',
  ],
  3: [
    'bā',
    'mā',
    'tā',
    'dà',
    'xiǎo',
    'rén',
    'kǒu',
    'shǒu',
    'mù',
    'rì',
    'yuè',
    'shuǐ',
    'chuán',
    'qiū',
    'xuě',
    'juān',
    'zhōng',
    'chē',
    'shū',
    'yǔ',
    'fēng',
    'yún',
    'huā',
    'niǎo',
    'má',
    'mǎ',
    'mà',
    'bá',
    'bǎ',
    'bà',
    'dá',
    'dǎ',
    'tǎ',
    'tà',
    'lǐ',
    'lí',
    'nǐ',
    'nì',
  ],
};
export const PAIRS: Record<number, number> = { 1: 6, 2: 8, 3: 10 };
export const TIME: Record<number, number> = { 1: 90, 2: 75, 3: 60 };

export const BATTERY = 10;

export type Card = { id: number; text: string; flipped: boolean; matched: boolean };

/** 生成牌组（确定性）：同一 seed → 同一副牌。 */
export function makeDeck(rng: ReturnType<typeof makeRng>, lv: number): Card[] {
  const pairCount = PAIRS[lv] ?? PAIRS[1];
  const pool = rng.shuffle(POOLS[lv] ?? POOLS[1]).slice(0, pairCount);
  return rng
    .shuffle([...pool, ...pool])
    .map((text, i) => ({ id: i, text, flipped: false, matched: false }));
}
