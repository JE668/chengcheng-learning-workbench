import { makeRng } from '@/lib/ga-engine';

/**
 * 液体分层（liquid-layers）的规则层：纯函数、只看种子。
 *
 * 杯子里从下往上：蜂蜜 1.4 → 清水 1.0 → 食用油 0.92（重的沉在下面）。
 * 物体放进去会一路往下沉，直到遇到比自己重的液体，就停在那层液体的表面上：
 *   d < 0.92        停在油面上（比油还轻）
 *   0.92 < d < 1.0  沉过油、停在油水之间
 *   1.0 < d < 1.4   沉过水和油、停在水蜜之间
 *   d > 1.4         三层都沉过去，落到杯底
 * 这比「浮/沉」两个筐多一层信息：孩子要连比三个数，还要说出「停在哪两层的交界」。
 */

export interface LayerLiquid {
  id: 'oil' | 'water' | 'honey';
  name: string;
  density: number;
  emoji: string;
}

/** 从下往上排：蜂蜜最重垫底，油最轻浮在最上面 */
export const LAYER_LIQUIDS: LayerLiquid[] = [
  { id: 'honey', name: '蜂蜜', density: 1.4, emoji: '🍯' },
  { id: 'water', name: '清水', density: 1, emoji: '💧' },
  { id: 'oil', name: '食用油', density: 0.92, emoji: '🫒' },
];

export type LayerSlot = 'oil-surface' | 'oil-water' | 'water-honey' | 'bottom';

export interface SlotInfo {
  id: LayerSlot;
  label: string;
  hint: string;
}

/** 四个停靠位置，按从高到低排（画面上就是从上往下） */
export const LAYER_SLOTS: SlotInfo[] = [
  { id: 'oil-surface', label: '油面上', hint: '比油还轻' },
  { id: 'oil-water', label: '油水之间', hint: '沉过油、浮在水上' },
  { id: 'water-honey', label: '水蜜之间', hint: '沉过水、浮在蜂蜜上' },
  { id: 'bottom', label: '杯底', hint: '比蜂蜜还重' },
];

export interface LayerObject {
  id: string;
  name: string;
  emoji: string;
  density: number;
  level: 1 | 2 | 3;
}

export const LAYER_OBJECTS: LayerObject[] = [
  { id: 'foam', name: '泡沫块', emoji: '🧊', density: 0.1, level: 1 },
  { id: 'cork', name: '软木塞', emoji: '🍾', density: 0.24, level: 2 },
  { id: 'wood', name: '木块', emoji: '🪵', density: 0.6, level: 1 },
  { id: 'apple', name: '苹果', emoji: '🍎', density: 0.8, level: 2 },
  { id: 'orange', name: '橙子', emoji: '🍊', density: 0.95, level: 1 },
  { id: 'ruler', name: '塑料尺', emoji: '📏', density: 1.08, level: 2 },
  { id: 'eraser', name: '橡皮', emoji: '🩹', density: 1.2, level: 1 },
  { id: 'marble', name: '玻璃弹珠', emoji: '🔮', density: 2.5, level: 1 },
  { id: 'stone', name: '小石子', emoji: '🪨', density: 2.6, level: 2 },
  { id: 'nail', name: '铁钉', emoji: '🔩', density: 7.8, level: 3 },
];

export interface LiquidLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 几杯 */
  goal: number;
  /** 每杯几个物体 */
  perJar: number;
  /** 滴管：放错一次漏一格 */
  drops: number;
}

export const LIQUID_LEVELS: LiquidLevelConfig[] = [
  {
    name: '学徒',
    title: '液体分层学徒',
    tag: '3 杯 · 每杯 3 个 · 3 格滴管',
    goal: 3,
    perJar: 3,
    drops: 3,
  },
  {
    name: '巧匠',
    title: '液体分层巧匠',
    tag: '4 杯 · 每杯 4 个 · 3 格滴管',
    goal: 4,
    perJar: 4,
    drops: 3,
  },
  {
    name: '大师',
    title: '液体分层大师',
    tag: '5 杯 · 每杯 5 个 · 2 格滴管',
    goal: 5,
    perJar: 5,
    drops: 2,
  },
];

export const LIQUID_BASE_SCORE = 14;
export const LIQUID_STREAK_BONUS = 2;
export const LIQUID_PERFECT_BONUS = 10;
export const LIQUID_WIN_DROP_BONUS = 10;

/** 判据只写这一遍：物体停在哪两层之间 */
export function slotOf(density: number): LayerSlot {
  if (density < 0.92) return 'oil-surface';
  if (density < 1) return 'oil-water';
  if (density < 1.4) return 'water-honey';
  return 'bottom';
}

export function normalizeLiquidLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function liquidConfig(level?: number): LiquidLevelConfig {
  return LIQUID_LEVELS[normalizeLiquidLevel(level) - 1];
}

export interface LiquidRound {
  objects: LayerObject[];
  prompt: string;
}

/** 物体密度离任何一层液体的密度太近就不出题（0.03 以内算边界，孩子没法定性） */
function tooClose(density: number): boolean {
  return LAYER_LIQUIDS.some((l) => Math.abs(l.density - density) < 0.03);
}

export function buildLiquidRun(seed: number, level?: number): LiquidRound[] {
  const lv = normalizeLiquidLevel(level);
  const cfg = LIQUID_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = LAYER_OBJECTS.filter((o) => o.level <= lv && !tooClose(o.density));
  const rounds: LiquidRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    const shuffled = rng.shuffle(pool);
    const picked: LayerObject[] = [];
    const usedSlots = new Set<LayerSlot>();
    for (const obj of shuffled) {
      if (picked.length >= cfg.perJar) break;
      // 前两个先占两个不同的停靠位置，剩下的照单收，保证一杯里至少有两层可比。
      if (picked.length < 2 && usedSlots.has(slotOf(obj.density))) continue;
      picked.push(obj);
      usedSlots.add(slotOf(obj.density));
    }
    rounds.push({
      objects: picked,
      prompt:
        '杯子里从下往上：蜂蜜 1.4、清水 1、食用油 0.92。把 ' +
        picked.length +
        ' 个物体放进它们会停的位置。',
    });
  }
  return rounds;
}
