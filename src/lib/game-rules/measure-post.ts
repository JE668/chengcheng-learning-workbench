/**
 * 量词快递站（measure-post）规则层。
 *
 * 包裹上贴着一个名词（带 emoji），孩子从邮戳架上挑一枚对的量词邮戳盖上去：
 * 「一〔只〕小狗」「一〔条〕小鱼」。盖错一次掉一枚邮戳，同一件包裹可以再盖。
 * 纯函数：给定种子与档位，产出整局的包裹与邮戳架（含干扰项），不碰 DOM / 时间。
 */
import { makeRng } from '@/lib/ga-engine';

export type MeasurePostCat = '动物量词' | '植物量词' | '自然量词' | '日常量词';

export interface MeasureItem {
  id: string;
  emoji: string;
  noun: string;
  /** 唯一正确的量词 */
  mw: string;
  cat: MeasurePostCat;
  /** 从第几档开始出现（1 学徒 / 2 伙计 / 3 店长） */
  lv: 1 | 2 | 3;
  /** 口语里也有人这么搭配的量词：不能拿来当干扰项 */
  avoid?: string[];
}

export const MEASURE_ITEMS: MeasureItem[] = [
  // ── 学徒档（22 条）─────────────────────────────────────────────
  { id: 'dog', emoji: '🐶', noun: '小狗', mw: '只', cat: '动物量词', lv: 1 },
  { id: 'cat', emoji: '🐱', noun: '小猫', mw: '只', cat: '动物量词', lv: 1 },
  { id: 'bird', emoji: '🐦', noun: '小鸟', mw: '只', cat: '动物量词', lv: 1 },
  { id: 'fish', emoji: '🐟', noun: '小鱼', mw: '条', cat: '动物量词', lv: 1 },
  { id: 'horse', emoji: '🐴', noun: '小马', mw: '匹', cat: '动物量词', lv: 1 },
  { id: 'rabbit', emoji: '🐰', noun: '小兔', mw: '只', cat: '动物量词', lv: 1 },
  { id: 'tree', emoji: '🌳', noun: '大树', mw: '棵', cat: '植物量词', lv: 1 },
  {
    id: 'flower',
    emoji: '🌷',
    noun: '鲜花',
    mw: '朵',
    cat: '植物量词',
    lv: 1,
    avoid: ['支', '束'],
  },
  { id: 'grass', emoji: '🌱', noun: '小草', mw: '棵', cat: '植物量词', lv: 1 },
  { id: 'mountain', emoji: '⛰️', noun: '大山', mw: '座', cat: '自然量词', lv: 1 },
  { id: 'rock', emoji: '🪨', noun: '石头', mw: '块', cat: '自然量词', lv: 1, avoid: ['颗'] },
  { id: 'star', emoji: '⭐', noun: '星星', mw: '颗', cat: '自然量词', lv: 1 },
  { id: 'book', emoji: '📖', noun: '图书', mw: '本', cat: '日常量词', lv: 1 },
  { id: 'pencil', emoji: '✏️', noun: '铅笔', mw: '支', cat: '日常量词', lv: 1, avoid: ['根'] },
  { id: 'umbrella', emoji: '☂️', noun: '雨伞', mw: '把', cat: '日常量词', lv: 1 },
  { id: 'paper', emoji: '📄', noun: '白纸', mw: '张', cat: '日常量词', lv: 1 },
  { id: 'lamp', emoji: '💡', noun: '台灯', mw: '盏', cat: '日常量词', lv: 1 },
  { id: 'clothes', emoji: '👕', noun: '上衣', mw: '件', cat: '日常量词', lv: 1 },
  { id: 'hat', emoji: '🧢', noun: '帽子', mw: '顶', cat: '日常量词', lv: 1 },
  { id: 'car', emoji: '🚗', noun: '汽车', mw: '辆', cat: '日常量词', lv: 1 },
  { id: 'plane', emoji: '✈️', noun: '飞机', mw: '架', cat: '日常量词', lv: 1 },
  { id: 'ship', emoji: '🚢', noun: '轮船', mw: '艘', cat: '日常量词', lv: 1 },

  // ── 伙计档（+28 条）────────────────────────────────────────────
  { id: 'tiger', emoji: '🐯', noun: '老虎', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'elephant', emoji: '🐘', noun: '大象', mw: '头', cat: '动物量词', lv: 2 },
  { id: 'frog', emoji: '🐸', noun: '青蛙', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'butterfly', emoji: '🦋', noun: '蝴蝶', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'bee', emoji: '🐝', noun: '蜜蜂', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'monkey', emoji: '🐵', noun: '猴子', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'duck', emoji: '🦆', noun: '鸭子', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'sheep', emoji: '🐑', noun: '绵羊', mw: '只', cat: '动物量词', lv: 2 },
  { id: 'leaf', emoji: '🍃', noun: '叶子', mw: '片', cat: '植物量词', lv: 2 },
  { id: 'banana', emoji: '🍌', noun: '香蕉', mw: '根', cat: '植物量词', lv: 2, avoid: ['把'] },
  { id: 'carrot', emoji: '🥕', noun: '胡萝卜', mw: '根', cat: '植物量词', lv: 2 },
  { id: 'rose', emoji: '🌹', noun: '玫瑰', mw: '朵', cat: '植物量词', lv: 2, avoid: ['支', '束'] },
  { id: 'mushroom', emoji: '🍄', noun: '蘑菇', mw: '朵', cat: '植物量词', lv: 2 },
  { id: 'rainbow', emoji: '🌈', noun: '彩虹', mw: '道', cat: '自然量词', lv: 2 },
  { id: 'lightning', emoji: '⚡', noun: '闪电', mw: '道', cat: '自然量词', lv: 2 },
  { id: 'rain', emoji: '🌧️', noun: '大雨', mw: '场', cat: '自然量词', lv: 2 },
  { id: 'wind', emoji: '🌬️', noun: '大风', mw: '阵', cat: '自然量词', lv: 2 },
  { id: 'river', emoji: '🏞️', noun: '小河', mw: '条', cat: '自然量词', lv: 2 },
  { id: 'scissors', emoji: '✂️', noun: '剪刀', mw: '把', cat: '日常量词', lv: 2 },
  { id: 'key', emoji: '🔑', noun: '钥匙', mw: '把', cat: '日常量词', lv: 2 },
  { id: 'flag', emoji: '🚩', noun: '红旗', mw: '面', cat: '日常量词', lv: 2 },
  { id: 'mirror', emoji: '🪞', noun: '镜子', mw: '面', cat: '日常量词', lv: 2 },
  { id: 'drum', emoji: '🥁', noun: '大鼓', mw: '面', cat: '日常量词', lv: 2 },
  { id: 'bed', emoji: '🛏️', noun: '小床', mw: '张', cat: '日常量词', lv: 2 },
  { id: 'tv', emoji: '📺', noun: '电视', mw: '台', cat: '日常量词', lv: 2 },
  { id: 'phone', emoji: '☎️', noun: '电话', mw: '部', cat: '日常量词', lv: 2 },
  { id: 'door', emoji: '🚪', noun: '大门', mw: '扇', cat: '日常量词', lv: 2 },
  { id: 'window', emoji: '🪟', noun: '窗户', mw: '扇', cat: '日常量词', lv: 2 },

  // ── 店长档（+37 条）────────────────────────────────────────────
  { id: 'giraffe', emoji: '🦒', noun: '长颈鹿', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'panda', emoji: '🐼', noun: '熊猫', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'turtle', emoji: '🐢', noun: '乌龟', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'squirrel', emoji: '🐿️', noun: '松鼠', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'snail', emoji: '🐌', noun: '蜗牛', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'ant', emoji: '🐜', noun: '蚂蚁', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'crab', emoji: '🦀', noun: '螃蟹', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'peacock', emoji: '🦚', noun: '孔雀', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'owl', emoji: '🦉', noun: '猫头鹰', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'dinosaur', emoji: '🦕', noun: '恐龙', mw: '只', cat: '动物量词', lv: 3 },
  { id: 'cucumber', emoji: '🥒', noun: '黄瓜', mw: '根', cat: '植物量词', lv: 3, avoid: ['条'] },
  { id: 'pine', emoji: '🌲', noun: '松树', mw: '棵', cat: '植物量词', lv: 3 },
  { id: 'lotus', emoji: '🪷', noun: '荷花', mw: '朵', cat: '植物量词', lv: 3 },
  { id: 'sunflower', emoji: '🌻', noun: '向日葵', mw: '朵', cat: '植物量词', lv: 3 },
  { id: 'fallen', emoji: '🍂', noun: '落叶', mw: '片', cat: '植物量词', lv: 3 },
  { id: 'branch', emoji: '🌿', noun: '树枝', mw: '根', cat: '植物量词', lv: 3, avoid: ['条'] },
  { id: 'desert', emoji: '🏜️', noun: '沙漠', mw: '片', cat: '自然量词', lv: 3 },
  { id: 'island', emoji: '🏝️', noun: '海岛', mw: '座', cat: '自然量词', lv: 3 },
  { id: 'snow', emoji: '❄️', noun: '大雪', mw: '场', cat: '自然量词', lv: 3 },
  { id: 'cloud', emoji: '☁️', noun: '白云', mw: '朵', cat: '自然量词', lv: 3, avoid: ['片', '团'] },
  { id: 'glasses', emoji: '👓', noun: '眼镜', mw: '副', cat: '日常量词', lv: 3 },
  { id: 'gloves', emoji: '🧤', noun: '手套', mw: '副', cat: '日常量词', lv: 3 },
  { id: 'shoes', emoji: '👟', noun: '鞋子', mw: '双', cat: '日常量词', lv: 3 },
  { id: 'socks', emoji: '🧦', noun: '袜子', mw: '双', cat: '日常量词', lv: 3 },
  { id: 'chopsticks', emoji: '🥢', noun: '筷子', mw: '双', cat: '日常量词', lv: 3 },
  { id: 'grapes', emoji: '🍇', noun: '葡萄', mw: '串', cat: '日常量词', lv: 3, avoid: ['颗'] },
  { id: 'candy', emoji: '🍬', noun: '糖果', mw: '颗', cat: '日常量词', lv: 3, avoid: ['块'] },
  { id: 'camera', emoji: '📷', noun: '相机', mw: '台', cat: '日常量词', lv: 3 },
  { id: 'computer', emoji: '💻', noun: '电脑', mw: '台', cat: '日常量词', lv: 3, avoid: ['部'] },
  { id: 'bike', emoji: '🚲', noun: '自行车', mw: '辆', cat: '日常量词', lv: 3 },
  { id: 'candle', emoji: '🕯️', noun: '蜡烛', mw: '支', cat: '日常量词', lv: 3, avoid: ['根'] },
  { id: 'ruler', emoji: '📏', noun: '尺子', mw: '把', cat: '日常量词', lv: 3, avoid: ['根'] },
  { id: 'painting', emoji: '🖼️', noun: '图画', mw: '幅', cat: '日常量词', lv: 3 },
  { id: 'bridge', emoji: '🌉', noun: '大桥', mw: '座', cat: '日常量词', lv: 3 },
  { id: 'milk', emoji: '🥛', noun: '牛奶', mw: '杯', cat: '日常量词', lv: 3 },
  { id: 'kite', emoji: '🪁', noun: '风筝', mw: '只', cat: '日常量词', lv: 3 },
  { id: 'chair', emoji: '🪑', noun: '椅子', mw: '把', cat: '日常量词', lv: 3 },
];

/** 铺子里出现过的全部量词（干扰项的来源）。 */
const MW_POOL: string[] = Array.from(new Set(MEASURE_ITEMS.map((it) => it.mw)));

export interface MeasurePostLevel {
  name: string;
  title: string;
  tag: string;
  /** 一局要寄出多少件包裹 */
  goal: number;
  /** 邮戳能用错几次 */
  burns: number;
  /** 邮戳架上摆几枚量词邮戳（1 枚正确 + 其余干扰） */
  tiles: number;
}

export const MEASURE_LEVELS: MeasurePostLevel[] = [
  { name: '学徒', title: '学徒邮差', tag: '4 枚邮戳', goal: 6, burns: 3, tiles: 4 },
  { name: '伙计', title: '伙计邮差', tag: '4 枚邮戳', goal: 8, burns: 3, tiles: 4 },
  { name: '店长', title: '店长邮差', tag: '5 枚邮戳', goal: 10, burns: 2, tiles: 5 },
];

export const MEASURE_BASE_SCORE = 12;
export const MEASURE_STREAK_BONUS = 2;
export const MEASURE_PERFECT_BONUS = 8;
export const MEASURE_WIN_BURN_BONUS = 10;

export function normalizeMeasureLevel(level: number | undefined | null): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  return n <= 1 ? 1 : n === 2 ? 2 : 3;
}

export interface MeasureRound {
  item: MeasureItem;
  /** 邮戳架上的量词（已打乱，恰好包含一个正确量词） */
  tiles: string[];
  /** 包裹上的说明文案（不泄露正确量词） */
  orderLine: string;
}

export function measureItemById(id: string): MeasureItem | undefined {
  return MEASURE_ITEMS.find((it) => it.id === id);
}

export function measureTag(r: Pick<MeasureRound, 'item'>): string {
  return r.item.cat;
}

/** 某件包裹的干扰项池：去掉正确量词与口语可替的量词。 */
function distractorsFor(item: MeasureItem): string[] {
  const banned = new Set([item.mw, ...(item.avoid ?? [])]);
  return MW_POOL.filter((mw) => !banned.has(mw));
}

export function buildMeasureRun(seed: number, level?: number): MeasureRound[] {
  const lv = normalizeMeasureLevel(level);
  const cfg = MEASURE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(MEASURE_ITEMS.filter((it) => it.lv <= lv));
  const picked = pool.slice(0, Math.min(cfg.goal, pool.length));
  return picked.map((item) => {
    const spare = rng.shuffle(distractorsFor(item));
    const tiles = rng.shuffle([item.mw, ...spare.slice(0, cfg.tiles - 1)]);
    return {
      item,
      tiles,
      orderLine: '顾客来寄「' + item.noun + '」，帮它盖上对的量词邮戳。',
    };
  });
}

export function isMeasureHint(mw: string): string {
  return '「' + mw + '」盖错了——换个邮戳再试试。';
}
