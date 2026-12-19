/**
 * 反义词搭桥（antonym-bridge）—— 规则层
 *
 * 河上断了一座桥：左岸立着一块木牌写着词，孩子要把反义词木料
 * 拖到中间的空桥板上，桥才接通。拖错一次桥板裂一道缝（耗一块木料）。
 *
 * 纯函数：不碰 Math.random / Date / DOM，服务端可用同一种子重放。
 */
import { makeRng } from '@/lib/ga-engine';

type Rng = ReturnType<typeof makeRng>;

export interface AntonymPair {
  id: string;
  left: string;
  right: string;
  emoji: string;
  level: 1 | 2 | 3;
}

/** 30 组常见反义词：学徒 10 组、巧匠 10 组、大师 10 组 */
export const ANTONYM_PAIRS: AntonymPair[] = [
  { id: 'a01', left: '大', right: '小', emoji: '🐘', level: 1 },
  { id: 'a02', left: '高', right: '矮', emoji: '🌳', level: 1 },
  { id: 'a03', left: '上', right: '下', emoji: '🪜', level: 1 },
  { id: 'a04', left: '前', right: '后', emoji: '🚶', level: 1 },
  { id: 'a05', left: '快', right: '慢', emoji: '🐇', level: 1 },
  { id: 'a06', left: '冷', right: '热', emoji: '🧊', level: 1 },
  { id: 'a07', left: '开', right: '关', emoji: '🚪', level: 1 },
  { id: 'a08', left: '长', right: '短', emoji: '📏', level: 1 },
  { id: 'a09', left: '多', right: '少', emoji: '🍎', level: 1 },
  { id: 'a10', left: '早', right: '晚', emoji: '⏰', level: 1 },
  { id: 'a11', left: '进', right: '出', emoji: '🚪', level: 2 },
  { id: 'a12', left: '里', right: '外', emoji: '🏠', level: 2 },
  { id: 'a13', left: '轻', right: '重', emoji: '🪶', level: 2 },
  { id: 'a14', left: '新', right: '旧', emoji: '📕', level: 2 },
  { id: 'a15', left: '甜', right: '苦', emoji: '🍬', level: 2 },
  { id: 'a16', left: '远', right: '近', emoji: '🗺️', level: 2 },
  { id: 'a17', left: '明', right: '暗', emoji: '🌞', level: 2 },
  { id: 'a18', left: '软', right: '硬', emoji: '🧸', level: 2 },
  { id: 'a19', left: '哭', right: '笑', emoji: '😢', level: 2 },
  { id: 'a20', left: '来', right: '去', emoji: '🏃', level: 2 },
  { id: 'a21', left: '胖', right: '瘦', emoji: '🐷', level: 3 },
  { id: 'a22', left: '干', right: '湿', emoji: '👕', level: 3 },
  { id: 'a23', left: '坐', right: '站', emoji: '🪑', level: 3 },
  { id: 'a24', left: '买', right: '卖', emoji: '🛒', level: 3 },
  { id: 'a25', left: '问', right: '答', emoji: '❓', level: 3 },
  { id: 'a26', left: '对', right: '错', emoji: '✔️', level: 3 },
  { id: 'a27', left: '真', right: '假', emoji: '🎭', level: 3 },
  { id: 'a28', left: '忙', right: '闲', emoji: '🐝', level: 3 },
  { id: 'a29', left: '醒', right: '睡', emoji: '😴', level: 3 },
  { id: 'a30', left: '黑', right: '白', emoji: '🌑', level: 3 },
];

export interface BridgeLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 要搭几座桥 */
  goal: number;
  /** 总木料（拖错一次耗一块） */
  planks: number;
  /** 每轮木料台上的张数（含正确反义词） */
  options: number;
}

export const BRIDGE_LEVELS: BridgeLevelConfig[] = [
  {
    name: '学徒',
    title: '搭桥学徒',
    tag: '3 座桥 · 4 块木料 · 4 张木牌',
    goal: 3,
    planks: 4,
    options: 4,
  },
  {
    name: '巧匠',
    title: '搭桥巧匠',
    tag: '4 座桥 · 4 块木料 · 5 张木牌',
    goal: 4,
    planks: 4,
    options: 5,
  },
  {
    name: '大师',
    title: '搭桥大师',
    tag: '5 座桥 · 3 块木料 · 6 张木牌',
    goal: 5,
    planks: 3,
    options: 6,
  },
];

export const BRIDGE_BASE_SCORE = 14;
export const BRIDGE_STREAK_BONUS = 2;
export const BRIDGE_PERFECT_BONUS = 8;
export const BRIDGE_WIN_PLANK_BONUS = 11;

export function normalizeBridgeLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return n as 1 | 2 | 3;
}

export interface BridgeRound {
  pair: AntonymPair;
  /** 木料台上的木牌，其中一张正好是 pair.right */
  options: string[];
  prompt: string;
}

/** 取反义词的对子（测试与视图共用） */
export function pairById(id: string): AntonymPair | undefined {
  return ANTONYM_PAIRS.find((p) => p.id === id);
}

function pickDistractors(rng: Rng, pair: AntonymPair, lv: number, count: number): string[] {
  // 干扰词取别的对子的「反义词」，既不等于答案，也不等于左岸那个词
  const pool = ANTONYM_PAIRS.filter(
    (p) => p.id !== pair.id && p.right !== pair.right && p.right !== pair.left
  ).map((p) => p.right);
  const unique = Array.from(new Set(pool));
  return rng.shuffle(unique).slice(0, count);
}

export function buildBridgeRun(seed: number, level: number): BridgeRound[] {
  const lv = normalizeBridgeLevel(level);
  const cfg = BRIDGE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(ANTONYM_PAIRS.filter((p) => p.level <= lv));
  const picked = pool.slice(0, cfg.goal);
  return picked.map((pair, i) => {
    const options = rng.shuffle([pair.right, ...pickDistractors(rng, pair, lv, cfg.options - 1)]);
    return {
      pair,
      options,
      prompt:
        '第 ' +
        (i + 1) +
        ' 座桥：左岸写着「' +
        pair.left +
        '」' +
        pair.emoji +
        '，把它的反义词拖到中间那块桥板上。',
    };
  });
}
