/**
 * 声调滑梯（tone-slide）—— 规则层：纯函数，无 DOM、无随机、无时间。
 *
 * 玩法：一架四个台阶的滑梯，台阶从低到高是「一声平 / 二声升 / 三声降升 / 四声降」。
 * 每轮给一个词语（带 emoji）和一个汉字，孩子把「音节小车」停到对的台阶上。
 * 停错一次，滑梯油少一格（油没了就收工）；一轮不错就有完美奖励，收工按剩油加分。
 *
 * 服务端用同一个种子 + buildToneRun 重放，判分口径与 useGaRun 完全一致。
 */
import { makeRng } from '@/lib/ga-engine';

export type ToneLevel = 1 | 2 | 3 | 4;

export interface ToneCard {
  id: string;
  /** 要判断声调的那个字 */
  char: string;
  /** 不带调的拼音，例如 ma */
  base: string;
  tone: ToneLevel;
  /** 提示词（词语），不含拼音，避免直接把答案写在脸上 */
  word: string;
  emoji: string;
  level: 1 | 2 | 3;
}

export const TONE_CARDS: ToneCard[] = [
  { id: 'ma1', char: '妈', base: 'ma', tone: 1, word: '妈妈', emoji: '👩', level: 1 },
  { id: 'ma2', char: '麻', base: 'ma', tone: 2, word: '麻绳', emoji: '🪢', level: 1 },
  { id: 'ma3', char: '马', base: 'ma', tone: 3, word: '马儿', emoji: '🐴', level: 1 },
  { id: 'shu1', char: '书', base: 'shu', tone: 1, word: '书本', emoji: '📖', level: 1 },
  { id: 'shu4', char: '树', base: 'shu', tone: 4, word: '大树', emoji: '🌳', level: 1 },
  { id: 'yu2', char: '鱼', base: 'yu', tone: 2, word: '小鱼', emoji: '🐟', level: 1 },
  { id: 'yu3', char: '雨', base: 'yu', tone: 3, word: '下雨', emoji: '🌧️', level: 1 },
  { id: 'hua1', char: '花', base: 'hua', tone: 1, word: '花朵', emoji: '🌸', level: 1 },
  { id: 'hua4', char: '画', base: 'hua', tone: 4, word: '画画', emoji: '🎨', level: 1 },
  { id: 'tian1', char: '天', base: 'tian', tone: 1, word: '天空', emoji: '☁️', level: 2 },
  { id: 'tian2', char: '田', base: 'tian', tone: 2, word: '田地', emoji: '🌾', level: 2 },
  { id: 'tang2', char: '糖', base: 'tang', tone: 2, word: '糖果', emoji: '🍬', level: 2 },
  { id: 'gou3', char: '狗', base: 'gou', tone: 3, word: '小狗', emoji: '🐶', level: 2 },
  { id: 'yun2', char: '云', base: 'yun', tone: 2, word: '白云', emoji: '⛅', level: 2 },
  { id: 'yue4', char: '月', base: 'yue', tone: 4, word: '月亮', emoji: '🌙', level: 2 },
  { id: 'niu2', char: '牛', base: 'niu', tone: 2, word: '小牛', emoji: '🐮', level: 2 },
  { id: 'guo3', char: '果', base: 'guo', tone: 3, word: '苹果', emoji: '🍎', level: 2 },
  { id: 'hai3', char: '海', base: 'hai', tone: 3, word: '大海', emoji: '🌊', level: 2 },
  { id: 'dian4', char: '电', base: 'dian', tone: 4, word: '电灯', emoji: '💡', level: 2 },
  { id: 'deng1', char: '灯', base: 'deng', tone: 1, word: '台灯', emoji: '🏮', level: 2 },
  { id: 'tu3', char: '土', base: 'tu', tone: 3, word: '泥土', emoji: '🟫', level: 3 },
  { id: 'tu4', char: '兔', base: 'tu', tone: 4, word: '兔子', emoji: '🐰', level: 3 },
  { id: 'hu2a', char: '湖', base: 'hu', tone: 2, word: '湖水', emoji: '🏞️', level: 3 },
  { id: 'hu3', char: '虎', base: 'hu', tone: 3, word: '老虎', emoji: '🐯', level: 3 },
  { id: 'hu2b', char: '壶', base: 'hu', tone: 2, word: '水壶', emoji: '🫖', level: 3 },
  { id: 'ku1', char: '哭', base: 'ku', tone: 1, word: '哭泣', emoji: '😭', level: 3 },
  { id: 'ku3', char: '苦', base: 'ku', tone: 3, word: '苦瓜', emoji: '🥒', level: 3 },
  { id: 'ku4', char: '裤', base: 'ku', tone: 4, word: '裤子', emoji: '👖', level: 3 },
  { id: 'qiao2', char: '桥', base: 'qiao', tone: 2, word: '小桥', emoji: '🌉', level: 3 },
  { id: 'niao3', char: '鸟', base: 'niao', tone: 3, word: '小鸟', emoji: '🐦', level: 3 },
  { id: 'miao2', char: '苗', base: 'miao', tone: 2, word: '树苗', emoji: '🌱', level: 3 },
  { id: 'miao3', char: '秒', base: 'miao', tone: 3, word: '一秒钟', emoji: '⏱️', level: 3 },
  { id: 'miao4', char: '庙', base: 'miao', tone: 4, word: '庙宇', emoji: '🏯', level: 3 },
];

export const TONE_MARKS: Record<ToneLevel, string> = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' };

export const TONE_NAMES: Record<ToneLevel, string> = {
  1: '第一声',
  2: '第二声',
  3: '第三声',
  4: '第四声',
};

/** 滑梯四个台阶：高度 1 最低（一声），4 最高（四声） */
export const TONE_STEPS: { tone: ToneLevel; shape: string; hint: string }[] = [
  { tone: 1, shape: '平', hint: '平平的，一路滑下去' },
  { tone: 2, shape: '升', hint: '往上扬' },
  { tone: 3, shape: '降升', hint: '先降再升' },
  { tone: 4, shape: '降', hint: '往下落' },
];

export interface ToneLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 一轮要滑几趟 */
  goal: number;
  /** 滑梯油，拖错一格就少一格 */
  lube: number;
}

export const TONE_LEVELS: ToneLevelConfig[] = [
  { name: '学徒', title: '三档台阶', tag: '四个声调认一认', goal: 4, lube: 3 },
  { name: '巧匠', title: '五档台阶', tag: '词语里的声调', goal: 5, lube: 3 },
  { name: '大师', title: '满档滑梯', tag: '同一个音节的四个调', goal: 5, lube: 2 },
];

export const TONE_BASE_SCORE = 13;
export const TONE_STREAK_BONUS = 2;
export const TONE_PERFECT_BONUS = 9;
export const TONE_WIN_LUBE_BONUS = 10;

export function normalizeToneLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level ?? 1));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(3, n) as 1 | 2 | 3;
}

export interface ToneRound {
  card: ToneCard;
  /** 屏幕上的提问，不带答案 */
  prompt: string;
}

function roundOf(card: ToneCard): ToneRound {
  return {
    card,
    prompt: '「' + card.word + '」' + card.emoji + ' 里的「' + card.char + '」，该停在哪一级台阶？',
  };
}

/** 同一音节里至少有 3 张牌的家庭（大师档用） */
function toneFamilies(): ToneCard[][] {
  const byBase = new Map<string, ToneCard[]>();
  for (const c of TONE_CARDS) {
    const list = byBase.get(c.base);
    if (list) list.push(c);
    else byBase.set(c.base, [c]);
  }
  return [...byBase.values()].filter((list) => list.length >= 3);
}

export function buildToneRun(seed: number, level?: number): ToneRound[] {
  const lv = normalizeToneLevel(level);
  const cfg = TONE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = TONE_CARDS.filter((c) => c.level <= lv);
  let picked: ToneCard[] = [];
  if (lv === 3) {
    // 大师档：先挑一个家庭里的三张同音节牌，让四声对比更明显。
    const fams = toneFamilies();
    const fam = rng.pick(fams);
    picked = rng.shuffle(fam.slice()).slice(0, 3);
    const rest = pool.filter((c) => !picked.includes(c));
    picked = picked.concat(rng.shuffle(rest.slice()).slice(0, cfg.goal - picked.length));
  } else {
    picked = rng.shuffle(pool.slice()).slice(0, cfg.goal);
  }
  return rng.shuffle(picked).map(roundOf);
}

export function toneById(id: string): ToneCard | undefined {
  return TONE_CARDS.find((c) => c.id === id);
}
