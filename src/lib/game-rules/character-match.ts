/**
 * character-match 的纯规则层（确定性生成器 / 常量），客户端组件与服务端重放校验共用。
 * ⚠️ 不要在这里引入 React / DOM / 有副作用的模块 —— 服务端会直接调用这些函数。
 */
import { makeRng } from '@/lib/ga-engine';
interface Pair {
  char: string;
  word: string;
  emoji: string;
}

/** 12 组「字 ↔ 图」：沿用第一版的词义，补上 emoji 作为图画面。 */
export const PAIRS: readonly Pair[] = [
  { char: '大', word: '大象', emoji: '🐘' },
  { char: '小', word: '小猫', emoji: '🐱' },
  { char: '日', word: '太阳', emoji: '☀️' },
  { char: '月', word: '月亮', emoji: '🌙' },
  { char: '水', word: '水滴', emoji: '💧' },
  { char: '木', word: '树木', emoji: '🌳' },
  { char: '口', word: '嘴巴', emoji: '👄' },
  { char: '手', word: '手掌', emoji: '✋' },
  { char: '火', word: '火苗', emoji: '🔥' },
  { char: '山', word: '高山', emoji: '⛰️' },
  { char: '人', word: '小人', emoji: '🧍' },
  { char: '门', word: '大门', emoji: '🚪' },
] as const;

const COUNT: Record<number, number> = { 1: 6, 2: 8, 3: 10 };
export const TIME: Record<number, number> = { 1: 90, 2: 75, 3: 60 };

export function pairCountFor(lv: number): number {
  return COUNT[Math.min(3, Math.max(1, lv))];
}

export interface Card {
  /** 牌面唯一 id：同一对的两张牌共享 pairId，id 为 pairId*2 / pairId*2+1 */
  id: number;
  pairId: number;
  kind: 'char' | 'word';
  char: string;
  word: string;
  emoji: string;
}

/** 两张牌是否属于同一组（配对规则唯一出口）。 */
export function isPair(a: Card, b: Card): boolean {
  return a.id !== b.id && a.pairId === b.pairId;
}

/**
 * 生成一桌牌：先按种子挑 pair 顺序，再让「字」和「图」交错洗牌。
 * rng 必须外部传入（纯函数），保证同种子同牌局。
 */
export function buildDeck(rng: ReturnType<typeof makeRng>, lv: number): Card[] {
  const n = pairCountFor(lv);
  const chosen = rng.shuffle([...PAIRS]).slice(0, n);
  const cards: Card[] = [];
  chosen.forEach((pair, pairId) => {
    cards.push({
      id: pairId * 2,
      pairId,
      kind: 'char',
      char: pair.char,
      word: pair.word,
      emoji: pair.emoji,
    });
    cards.push({
      id: pairId * 2 + 1,
      pairId,
      kind: 'word',
      char: pair.char,
      word: pair.word,
      emoji: pair.emoji,
    });
  });
  return rng.shuffle(cards);
}

/** 首帧固定牌序：只取前 N 组，不洗牌（SSR 与客户端首帧一致）。 */
export function initialDeck(lv: number): Card[] {
  return buildDeck(makeRng(1), lv);
}

/** 复盘用的题型标签：翻到的是汉字对还是词语对。 */
export function pairTag(kind: Card['kind']): string {
  return kind === 'char' ? '汉字配对' : '词语配对';
}
