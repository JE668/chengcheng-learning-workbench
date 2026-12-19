/**
 * 草原食物链（food-chain）规则层。
 *
 * 每局给几条食物链：起点和终点写在牌子上，中间的生物要从卡片架上一环一环接上去。
 * 接错一环就流失一格生态能量（能量用完这局就散了），卡片用过的不能再用。
 *
 * 纯函数，不得引入 React / DOM / Math.random / Date：服务端要用同一个种子重放判分。
 */
import { makeRng } from '@/lib/ga-engine';

export interface ChainStep {
  id: string;
  name: string;
  emoji: string;
}

export interface FoodChain {
  id: string;
  steps: ChainStep[];
  /** 这一条链的科普说明，打通之后给孩子看 */
  zh: string;
  level: 1 | 2 | 3;
}

const SUN: ChainStep = { id: 'sun', name: '阳光', emoji: '☀️' };
const GRASS: ChainStep = { id: 'grass', name: '草', emoji: '🌿' };
const RABBIT: ChainStep = { id: 'rabbit', name: '兔', emoji: '🐰' };
const LOCUST: ChainStep = { id: 'locust', name: '蝗虫', emoji: '🦗' };
const FROG: ChainStep = { id: 'frog', name: '青蛙', emoji: '🐸' };
const SNAKE: ChainStep = { id: 'snake', name: '蛇', emoji: '🐍' };
const LEAF: ChainStep = { id: 'leaf', name: '树叶', emoji: '🍃' };
const CATERPILLAR: ChainStep = { id: 'caterpillar', name: '毛毛虫', emoji: '🐛' };
const BIRD: ChainStep = { id: 'bird', name: '小鸟', emoji: '🐦' };
const EAGLE: ChainStep = { id: 'eagle', name: '老鹰', emoji: '🦅' };
const FOX: ChainStep = { id: 'fox', name: '狐狸', emoji: '🦊' };
const WOLF: ChainStep = { id: 'wolf', name: '狼', emoji: '🐺' };
const ALGAE: ChainStep = { id: 'algae', name: '海藻', emoji: '🪸' };
const SHRIMP: ChainStep = { id: 'shrimp', name: '小虾', emoji: '🦐' };
const FISH: ChainStep = { id: 'fish', name: '小鱼', emoji: '🐟' };
const BIGFISH: ChainStep = { id: 'bigfish', name: '大鱼', emoji: '🐠' };
const PLANKTON: ChainStep = { id: 'plankton', name: '浮游植物', emoji: '🟢' };
const RICE: ChainStep = { id: 'rice', name: '水稻', emoji: '🌾' };
const MOUSE: ChainStep = { id: 'mouse', name: '老鼠', emoji: '🐭' };
const OWL: ChainStep = { id: 'owl', name: '猫头鹰', emoji: '🦉' };
const COW: ChainStep = { id: 'cow', name: '牛', emoji: '🐄' };
const HUMAN: ChainStep = { id: 'human', name: '人', emoji: '🧒' };
const SHARK: ChainStep = { id: 'shark', name: '鲨鱼', emoji: '🦈' };
const WORM: ChainStep = { id: 'worm', name: '蚯蚓', emoji: '🪱' };
const CHICKEN: ChainStep = { id: 'chicken', name: '鸡', emoji: '🐔' };
const LIZARD: ChainStep = { id: 'lizard', name: '蜥蜴', emoji: '🦎' };
const SPARROW: ChainStep = { id: 'sparrow', name: '麻雀', emoji: '🐤' };

export const FOOD_CHAINS: FoodChain[] = [
  { id: 'c1', steps: [SUN, GRASS, RABBIT], zh: '阳光照出青草，兔子吃草长大。', level: 1 },
  { id: 'c2', steps: [GRASS, LOCUST, FROG], zh: '蝗虫啃青草，青蛙吃蝗虫。', level: 1 },
  { id: 'c3', steps: [LEAF, CATERPILLAR, BIRD], zh: '毛毛虫吃树叶，小鸟吃毛毛虫。', level: 1 },
  { id: 'c4', steps: [RICE, MOUSE, SNAKE], zh: '老鼠偷稻谷，蛇吃老鼠。', level: 1 },
  { id: 'c5', steps: [GRASS, COW, HUMAN], zh: '牛吃青草，人喝牛奶也吃牛肉。', level: 1 },
  { id: 'c6', steps: [SUN, GRASS, RABBIT, FOX], zh: '阳光→草→兔→狐：能量一路往下传，越往后越少。', level: 2 },
  { id: 'c7', steps: [GRASS, LOCUST, FROG, SNAKE], zh: '草→蝗虫→青蛙→蛇，田里最常见的一条链。', level: 2 },
  { id: 'c8', steps: [LEAF, CATERPILLAR, BIRD, EAGLE], zh: '树叶→毛毛虫→小鸟→老鹰。', level: 2 },
  { id: 'c9', steps: [ALGAE, SHRIMP, FISH, BIGFISH], zh: '海藻→小虾→小鱼→大鱼，海洋里的能量也这样传。', level: 2 },
  { id: 'c10', steps: [SUN, GRASS, LOCUST, FROG, SNAKE], zh: '五环长链：阳光→草→蝗虫→青蛙→蛇。', level: 3 },
  { id: 'c11', steps: [SUN, LEAF, CATERPILLAR, BIRD, EAGLE], zh: '森林长链：阳光→树叶→毛毛虫→小鸟→老鹰。', level: 3 },
  { id: 'c12', steps: [SUN, PLANKTON, SHRIMP, FISH, BIGFISH], zh: '海洋长链：浮游植物是海里所有能量的起点。', level: 3 },
  { id: 'c13', steps: [SUN, GRASS, RABBIT, FOX, WOLF], zh: '草原长链：狐狸也会被狼吃掉。', level: 3 },
  { id: 'c14', steps: [SUN, RICE, MOUSE, SNAKE, OWL], zh: '农田长链：猫头鹰夜里出来抓蛇。', level: 3 },
  { id: 'c15', steps: [SUN, PLANKTON, FISH, BIGFISH, SHARK], zh: '海里最大的捕食者鲨鱼，能量也来自小小的浮游植物。', level: 3 },
  { id: 'c16', steps: [SUN, LEAF, WORM, CHICKEN, FOX], zh: '蚯蚓翻土吃落叶，鸡吃蚯蚓，狐狸吃鸡。', level: 3 },
  { id: 'c17', steps: [SUN, GRASS, LOCUST, LIZARD, EAGLE], zh: '蜥蜴吃蝗虫，老鹰从天上扑下来。', level: 3 },
  { id: 'c18', steps: [SUN, RICE, LOCUST, SPARROW, EAGLE], zh: '麻雀啄蝗虫护稻田，自己也会被老鹰抓。', level: 3 },
  { id: 'c19', steps: [SUN, PLANKTON, SHRIMP, FISH], zh: '浮游植物→小虾→小鱼：海洋食物链的下半截。', level: 2 },
  { id: 'c20', steps: [SUN, LEAF, WORM, CHICKEN], zh: '落叶被蚯蚓吃掉，鸡再吃蚯蚓。', level: 2 },
];

export interface ChainLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 本档要接几条链 */
  goal: number;
  /** 每局有几格生态能量（接错一环流失一格） */
  energy: number;
  /** 每条链混进几张别的链的生物（干扰卡） */
  decoys: number;
}

export const CHAIN_LEVELS: ChainLevelConfig[] = [
  { name: '学徒', title: '护林学徒', tag: '3 条链 · 3 格能量 · 2 张干扰', goal: 3, energy: 3, decoys: 2 },
  { name: '巧匠', title: '护林巧匠', tag: '4 条链 · 3 格能量 · 3 张干扰', goal: 4, energy: 3, decoys: 3 },
  { name: '大师', title: '护林大师', tag: '5 条链 · 2 格能量 · 3 张干扰', goal: 5, energy: 2, decoys: 3 },
];

/** 每接对一环的基础分 */
export const CHAIN_BASE_SCORE = 13;
/** 连对奖励（每连一次多给这么多） */
export const CHAIN_STREAK_BONUS = 2;
/** 一条链一次没错：完美奖励 */
export const CHAIN_PERFECT_BONUS = 9;
/** 全部接完：每剩一格能量给这么多 */
export const CHAIN_WIN_ENERGY_BONUS = 10;

export function normalizeChainLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n) || n < 1) return 1;
  return (n > 3 ? 3 : n) as 1 | 2 | 3;
}

export interface ChainRound {
  chain: FoodChain;
  /** 卡片架：这一条链的生物 id + 干扰生物 id（已洗牌） */
  rack: string[];
  /** 牌子上的提示（只给起点和终点，不点破中间） */
  prompt: string;
}

const STEP_BY_ID = new Map<string, ChainStep>();
for (const c of FOOD_CHAINS) for (const s of c.steps) if (!STEP_BY_ID.has(s.id)) STEP_BY_ID.set(s.id, s);

export function chainStep(id: string): ChainStep {
  return STEP_BY_ID.get(id) ?? { id, name: id, emoji: '❓' };
}

/**
 * 按种子生成一整局（goal 条链）。
 *
 * 干扰卡从「别的链」的生物里取，且一定不含本条链的任何一环 ——
 * 否则孩子会看到两张同名卡，这一局就变成数卡片的游戏了。
 */
export function buildChainRun(seed: number, level?: number): ChainRound[] {
  const lv = normalizeChainLevel(level);
  const cfg = CHAIN_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  // 同一档的链长度固定（3/4/5 环），所以只取本档链：换档就是换长度，别混着来
  const pool = rng.shuffle(FOOD_CHAINS.filter((c) => c.level === lv));
  const picked = pool.slice(0, Math.min(cfg.goal, pool.length));
  return picked.map((chain) => {
    const own = new Set(chain.steps.map((s) => s.id));
    const others = rng.shuffle(
      FOOD_CHAINS.filter((c) => c.id !== chain.id).flatMap((c) => c.steps.map((s) => s.id))
    );
    const decoys: string[] = [];
    for (const id of others) {
      if (decoys.length >= cfg.decoys) break;
      if (own.has(id) || decoys.includes(id)) continue;
      decoys.push(id);
    }
    const first = chain.steps[0];
    const last = chain.steps[chain.steps.length - 1];
    return {
      chain,
      // 起点卡已经挂在第一环上（牌子上写着起点），架子上只放后面的生物
      rack: rng.shuffle(chain.steps.slice(1).map((s) => s.id).concat(decoys)),
      prompt:
        '从「' +
        first.name +
        '」一路到「' +
        last.name +
        '」：把中间的生物一环一环接上去。',
    };
  });
}
