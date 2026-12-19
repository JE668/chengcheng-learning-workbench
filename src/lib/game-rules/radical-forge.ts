/**
 * 偏旁锻造铺（radical-forge）规则层。
 *
 * 铺子的招牌上写着今天要打的那个字，孩子从部件架上先取偏旁（左半）、再取右半，
 * 两半合起来才是一个字。取错就废一次墨汁，字坯要重打。
 *
 * 纯函数，不得引入 React / DOM / Math.random / Date：服务端要用同一个种子重放判分。
 */
import { makeRng } from '@/lib/ga-engine';

export interface RadicalChar {
  id: string;
  char: string;
  /** 左半（偏旁） */
  left: string;
  /** 右半（部件） */
  right: string;
  /** 组词提示，例如「晴天」 */
  word: string;
  emoji: string;
  level: 1 | 2 | 3;
}

export const RADICAL_CHARS: RadicalChar[] = [
  // 学徒：青字家族与马字家族
  { id: 'qing-clear', char: '清', left: '氵', right: '青', word: '清水', emoji: '💧', level: 1 },
  { id: 'qing-ask', char: '请', left: '讠', right: '青', word: '请客', emoji: '🙏', level: 1 },
  { id: 'qing-feel', char: '情', left: '忄', right: '青', word: '心情', emoji: '💗', level: 1 },
  { id: 'qing-sunny', char: '晴', left: '日', right: '青', word: '晴天', emoji: '☀️', level: 1 },
  { id: 'ma-mother', char: '妈', left: '女', right: '马', word: '妈妈', emoji: '👩', level: 1 },
  { id: 'ma-question', char: '吗', left: '口', right: '马', word: '好吗', emoji: '❓', level: 1 },
  // 巧匠：工字家族与白字家族
  { id: 'gong-river', char: '江', left: '氵', right: '工', word: '长江', emoji: '🌊', level: 2 },
  { id: 'gong-red', char: '红', left: '纟', right: '工', word: '红色', emoji: '🧣', level: 2 },
  { id: 'ma-code', char: '码', left: '石', right: '马', word: '号码', emoji: '🔢', level: 2 },
  { id: 'ma-ant', char: '蚂', left: '虫', right: '马', word: '蚂蚁', emoji: '🐜', level: 2 },
  { id: 'bai-clap', char: '拍', left: '扌', right: '白', word: '拍手', emoji: '👏', level: 2 },
  { id: 'bai-fear', char: '怕', left: '忄', right: '白', word: '害怕', emoji: '😨', level: 2 },
  // 大师：元字家族与朱字家族
  { id: 'qing-eye', char: '睛', left: '目', right: '青', word: '眼睛', emoji: '👁️', level: 3 },
  { id: 'qing-spirit', char: '精', left: '米', right: '青', word: '精神', emoji: '✨', level: 3 },
  { id: 'yuan-garden', char: '园', left: '囗', right: '元', word: '花园', emoji: '🌷', level: 3 },
  { id: 'yuan-far', char: '远', left: '辶', right: '元', word: '远方', emoji: '🛣️', level: 3 },
  { id: 'yuan-play', char: '玩', left: '王', right: '元', word: '玩耍', emoji: '🧸', level: 3 },
  { id: 'zhu-pearl', char: '珠', left: '王', right: '朱', word: '珍珠', emoji: '📿', level: 3 },
  { id: 'zhu-spider', char: '蛛', left: '虫', right: '朱', word: '蜘蛛', emoji: '🕷️', level: 3 },
];

export function radicalCharById(id: string): RadicalChar | undefined {
  return RADICAL_CHARS.find((c) => c.id === id);
}

export interface ForgeLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 本档要打几个字 */
  goal: number;
  /** 一局能废几次墨汁 */
  ink: number;
  /** 每个字坯混进几张干扰部件 */
  decoys: number;
}

export const FORGE_LEVELS: ForgeLevelConfig[] = [
  {
    name: '学徒',
    title: '锻造学徒',
    tag: '3 个字 · 4 滴墨 · 4 张部件',
    goal: 3,
    ink: 4,
    decoys: 2,
  },
  {
    name: '巧匠',
    title: '锻造巧匠',
    tag: '4 个字 · 3 滴墨 · 5 张部件',
    goal: 4,
    ink: 3,
    decoys: 3,
  },
  {
    name: '大师',
    title: '锻造大师',
    tag: '5 个字 · 2 滴墨 · 6 张部件',
    goal: 5,
    ink: 2,
    decoys: 4,
  },
];

/** 每放对一个部件的基础分 */
export const FORGE_BASE_SCORE = 12;
/** 连对奖励（每连一次多给这么多） */
export const FORGE_STREAK_BONUS = 2;
/** 一个字两半都一次放对：完美奖励 */
export const FORGE_PERFECT_BONUS = 8;
/** 全部打完：每剩一滴墨给这么多 */
export const FORGE_WIN_INK_BONUS = 10;
/** 同家族连击：连续两个字共用同一个右半（青/马/工/白/元/朱），每对给这么多 */
export const FORGE_FAMILY_BONUS = 6;

export function normalizeForgeLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n) || n < 1) return 1;
  return (n > 3 ? 3 : n) as 1 | 2 | 3;
}

/**
 * 同一个右半的整个家族（认字用）：孩子打出一个字后，
 * 顺手把「右边一样的还有这些」摆出来，形声字按偏旁归类记得住。
 */
export function familyChars(right: string, level?: number): RadicalChar[] {
  const lv = level === undefined ? 3 : normalizeForgeLevel(level);
  return RADICAL_CHARS.filter((c) => c.right === right && c.level <= lv).sort(
    (a, b) => a.level - b.level || a.id.localeCompare(b.id)
  );
}

/** 连续两块字坯共用同一个右半的次数（一局全部打完时的「同家族连击」） */
export function familyPairs(rounds: readonly ForgeRound[]): number {
  let pairs = 0;
  for (let i = 1; i < rounds.length; i += 1) {
    if (rounds[i].target.right === rounds[i - 1].target.right) pairs += 1;
  }
  return pairs;
}

export interface ForgeRound {
  target: RadicalChar;
  /** 部件架：两半正确部件 + 干扰部件（已洗牌） */
  rack: string[];
  /** 招牌提示（给出组词与 emoji，不直接说哪张卡是对的） */
  prompt: string;
}

/**
 * 按种子生成一整局（goal 个字坯）。
 *
 * 干扰部件从别的字的偏旁/部件里取，且一定不含本字的任何一半 ——
 * 否则「看起来也对」的卡会让这一局变成运气游戏。
 */
export function buildForgeRun(seed: number, level?: number): ForgeRound[] {
  const lv = normalizeForgeLevel(level);
  const cfg = FORGE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = RADICAL_CHARS.filter((c) => c.level <= lv);
  // 造题顺序：按家族成块取字，让「同家族连击」每局都能真撞上（至少一对）。
  const families = rng.shuffle(Array.from(new Set(pool.map((c) => c.right))));
  const picked: RadicalChar[] = [];
  for (const right of families) {
    if (picked.length >= cfg.goal) break;
    const members = rng.shuffle(pool.filter((c) => c.right === right));
    const room = cfg.goal - picked.length;
    // 家族里还有第二个字、且装得下，就一次取两个；否则只取一个。
    const take = Math.min(members.length, room >= 2 ? 2 : 1);
    picked.push(...members.slice(0, take));
  }
  // 兜底：家族不够时（字表极小才会发生）从剩下的字里补。
  if (picked.length < cfg.goal) {
    const rest = rng.shuffle(pool.filter((c) => !picked.some((p) => p.id === c.id)));
    picked.push(...rest.slice(0, cfg.goal - picked.length));
  }
  return picked.map((target) => {
    const own = new Set([target.left, target.right]);
    const others = rng.shuffle(
      RADICAL_CHARS.filter((c) => c.id !== target.id).flatMap((c) => [c.left, c.right])
    );
    const decoys: string[] = [];
    for (const part of others) {
      if (decoys.length >= cfg.decoys) break;
      if (own.has(part) || decoys.includes(part)) continue;
      decoys.push(part);
    }
    const rack = rng.shuffle([target.left, target.right, ...decoys]);
    return {
      target,
      rack,
      prompt:
        '招牌上写着「' +
        target.char +
        '」（' +
        target.word +
        ' ' +
        target.emoji +
        '）：先放偏旁，再放右半。',
    };
  });
}
