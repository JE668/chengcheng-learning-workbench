/**
 * word-match 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
export type Rng = ReturnType<typeof makeRng>;

const WORDS = [
  { en: 'apple', zh: '苹果' },
  { en: 'cat', zh: '小猫' },
  { en: 'dog', zh: '小狗' },
  { en: 'sun', zh: '太阳' },
  { en: 'moon', zh: '月亮' },
  { en: 'book', zh: '书本' },
  { en: 'water', zh: '水' },
  { en: 'bird', zh: '小鸟' },
  { en: 'fish', zh: '鱼' },
  { en: 'star', zh: '星星' },
  { en: 'ball', zh: '球' },
  { en: 'tree', zh: '树' },
  { en: 'car', zh: '汽车' },
  { en: 'red', zh: '红色' },
  { en: 'happy', zh: '开心' },
  { en: 'milk', zh: '牛奶' },
];

export const COUNT: Record<number, number> = { 1: 6, 2: 7, 3: 8 };
export const TIME: Record<number, number> = { 1: 100, 2: 90, 3: 80 };
export const BATTERY = 10;

export type Card = {
  id: number;
  text: string;
  kind: 'en' | 'zh';
  flipped: boolean;
  matched: boolean;
};

/** 生成一副牌（确定性）。 */
export function makeDeck(rng: Rng, pairCount: number): { pairs: typeof WORDS; deck: Card[] } {
  const pairs = rng.shuffle(WORDS).slice(0, pairCount);
  const deck = rng
    .shuffle(
      pairs.flatMap((p, i) => [
        { id: i * 2, text: p.en, kind: 'en' as const, flipped: false, matched: false },
        { id: i * 2 + 1, text: p.zh, kind: 'zh' as const, flipped: false, matched: false },
      ])
    )
    .map((c, i) => ({ ...c, id: i }));
  return { pairs, deck };
}
