/**
 * 浮沉实验（float-sink）—— 规则层：纯函数，无 DOM、无随机、无时间。
 *
 * 玩法：每轮给一盆液体（水 1.0 / 油 0.92 / 盐水 1.1 / 蜂蜜 1.4）和几个物体，
 * 物体卡上写着密度，孩子把每张卡拖进「浮起来」或「沉下去」的筐。
 * 判据只有一条：密度比液体小的浮，比液体大的沉。
 * 放错一次漏一格水（水漏光就收工）；一轮全对有完美奖励，收工按剩水加分。
 */
import { makeRng } from '@/lib/ga-engine';

export interface Liquid {
  id: string;
  name: string;
  /** g/cm³ */
  density: number;
  emoji: string;
}

export const LIQUIDS: Liquid[] = [
  { id: 'water', name: '清水', density: 1, emoji: '💧' },
  { id: 'oil', name: '食用油', density: 0.92, emoji: '🫒' },
  { id: 'salt', name: '盐水', density: 1.1, emoji: '🧂' },
  { id: 'honey', name: '蜂蜜', density: 1.4, emoji: '🍯' },
];

export interface FloatObject {
  id: string;
  name: string;
  /** g/cm³ */
  density: number;
  emoji: string;
  level: 1 | 2 | 3;
}

export const OBJECTS: FloatObject[] = [
  { id: 'foam', name: '泡沫块', density: 0.1, emoji: '🫧', level: 1 },
  { id: 'wood', name: '木块', density: 0.6, emoji: '🪵', level: 1 },
  { id: 'apple', name: '苹果', density: 0.8, emoji: '🍎', level: 1 },
  { id: 'ice', name: '冰块', density: 0.9, emoji: '🧊', level: 1 },
  { id: 'eraser', name: '橡皮', density: 1.2, emoji: '🧽', level: 1 },
  { id: 'pebble', name: '小石子', density: 2.6, emoji: '🪨', level: 1 },
  { id: 'ruler', name: '塑料尺', density: 1.05, emoji: '📏', level: 2 },
  { id: 'glass', name: '玻璃弹珠', density: 2.5, emoji: '🔮', level: 2 },
  { id: 'iron', name: '铁钉', density: 7.8, emoji: '🔩', level: 2 },
  { id: 'cork', name: '软木塞', density: 0.24, emoji: '🍾', level: 3 },
  { id: 'orange', name: '橙子', density: 0.95, emoji: '🍊', level: 3 },
  { id: 'egg', name: '鸡蛋', density: 1.03, emoji: '🥚', level: 3 },
  { id: 'coin', name: '硬币', density: 8.9, emoji: '🪙', level: 3 },
];

export type Bin = 'float' | 'sink';

export const BIN_LABELS: Record<Bin, string> = { float: '浮起来', sink: '沉下去' };

/** 判据：密度比液体小就浮，其余都沉（相等按沉算，但出题时已经排掉了相等） */
export function sideOf(obj: FloatObject, liquid: Liquid): Bin {
  return obj.density < liquid.density ? 'float' : 'sink';
}

export interface FloatLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 轮数 */
  goal: number;
  /** 每轮几个物体 */
  objs: number;
  /** 水盆漏几格 */
  spill: number;
  /** 这一档会出现的液体 */
  liquids: string[];
}

export const FLOAT_LEVELS: FloatLevelConfig[] = [
  {
    name: '学徒',
    title: '一杯清水',
    tag: '3 轮 · 3 个物体 · 只有清水',
    goal: 3,
    objs: 3,
    spill: 3,
    liquids: ['water'],
  },
  {
    name: '巧匠',
    title: '清水与盐水',
    tag: '3 轮 · 4 个物体 · 盐水更重',
    goal: 3,
    objs: 4,
    spill: 3,
    liquids: ['water', 'salt'],
  },
  {
    name: '大师',
    title: '四盆液体',
    tag: '4 轮 · 5 个物体 · 油蜂蜜都来',
    goal: 4,
    objs: 5,
    spill: 2,
    liquids: ['water', 'oil', 'salt', 'honey'],
  },
];

export const FLOAT_BASE_SCORE = 12;
export const FLOAT_STREAK_BONUS = 2;
export const FLOAT_PERFECT_BONUS = 8;
export const FLOAT_WIN_SPILL_BONUS = 10;

export function normalizeFloatLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level ?? 1));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(3, n) as 1 | 2 | 3;
}

export interface FloatRound {
  liquid: Liquid;
  objects: FloatObject[];
  prompt: string;
}

function liquidById(id: string): Liquid {
  return LIQUIDS.find((l) => l.id === id) ?? LIQUIDS[0];
}

/** 液体名字里带「盐水」「蜂蜜」时，题面顺便说一句「比水重」帮孩子建模 */
function liquidHint(liquid: Liquid): string {
  if (liquid.density > 1.05) return liquid.name + '比清水重得多';
  if (liquid.density < 0.99) return liquid.name + '比清水还轻';
  if (liquid.density > 1) return liquid.name + '比清水重一点';
  return liquid.name + '的密度是 1';
}

export function buildFloatRun(seed: number, level?: number): FloatRound[] {
  const lv = normalizeFloatLevel(level);
  const cfg = FLOAT_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = OBJECTS.filter((o) => o.level <= lv);
  const rounds: FloatRound[] = [];
  for (let r = 0; r < cfg.goal; r += 1) {
    const liquid = liquidById(rng.pick(cfg.liquids));
    // 密度和液体相等（差 0.03 以内）的物体不出题，免得孩子算到边界上没法定性。
    const usable = pool.filter((o) => Math.abs(o.density - liquid.density) > 0.03);
    let picked = rng.shuffle(usable.slice()).slice(0, cfg.objs);
    // 每一轮至少一个浮的、一个沉的，否则这轮等于没教东西。
    const hasFloat = picked.some((o) => sideOf(o, liquid) === 'float');
    const hasSink = picked.some((o) => sideOf(o, liquid) === 'sink');
    if (!hasFloat || !hasSink) {
      const wantFloat = !hasFloat;
      const fix = OBJECTS.filter((o) => Math.abs(o.density - liquid.density) > 0.03).find(
        (o) => sideOf(o, liquid) === (wantFloat ? 'float' : 'sink') && !picked.includes(o)
      );
      if (fix) picked = [fix, ...picked.slice(1)];
    }
    picked = rng.shuffle(picked);
    rounds.push({
      liquid,
      objects: picked,
      prompt:
        '这一盆是' +
        liquid.name +
        '（' +
        liquidHint(liquid) +
        '）。把每个物体放进对的筐：比它轻的浮，比它重的沉。',
    });
  }
  return rounds;
}
