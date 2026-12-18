/**
 * 💞 萌可默契（Moko Bond）—— 玩游戏也能和镇守萌可变成更懂彼此的好伙伴。
 *
 * 设计：
 *  · 每局结束都会给「镇守萌可」加默契值 = 完成分 10 + 本局得分（单局封顶 310）；
 *    玩得越好、越常来，默契等级越高。
 *  · 默契按「萌可」累计（不是按游戏）：正正萌可同时镇守计算挑战与口算达人，
 *    玩哪一个都算和正正萌可的默契。
 *  · 纯偏好（localStorage，键 cc:mokoBond:v1:<mokoKey>），与游戏难度记忆同一层，
 *    不进服务端、不参与积分/排名，坏了最多回到 Lv.1。
 *
 * 本文件全部为纯函数（读写 localStorage 在函数体内做 window 守卫），
 * 供 GameShell 与 MokoCoach 复用，也方便单测。
 */

export interface MokoBondTier {
  level: number;
  title: string;
  /** 达到本等级所需的累计默契值 */
  at: number;
}

/** 默契等级表（从低到高）。文案都是「一起玩出来的关系」。 */
export const MOKO_BOND_TIERS: readonly MokoBondTier[] = [
  { level: 1, title: '初识伙伴', at: 0 },
  { level: 2, title: '默契搭档', at: 100 },
  { level: 3, title: '心有灵犀', at: 280 },
  { level: 4, title: '魔法挚友', at: 600 },
  { level: 5, title: '永恒守护', at: 1200 },
];

export const MOKO_BOND_PREFIX = 'cc:mokoBond:v1:';

export interface MokoBondStatus {
  xp: number;
  level: number;
  title: string;
  /** 本级起点 */
  at: number;
  /** 下一级门槛，满级为 null */
  nextAt: number | null;
  /** 距下一级还差多少（满级为 0） */
  toNext: number;
  /** 本级进度 0..100（满级为 100） */
  pct: number;
  maxed: boolean;
}

/** 把累计默契值换算成等级与进度（纯函数，不读写存储）。 */
export function bondStatus(xp: number): MokoBondStatus {
  const safe = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let idx = 0;
  for (let i = 0; i < MOKO_BOND_TIERS.length; i++) {
    if (safe >= MOKO_BOND_TIERS[i].at) idx = i;
  }
  const tier = MOKO_BOND_TIERS[idx];
  const next = MOKO_BOND_TIERS[idx + 1] ?? null;
  if (!next) {
    return {
      xp: safe,
      level: tier.level,
      title: tier.title,
      at: tier.at,
      nextAt: null,
      toNext: 0,
      pct: 100,
      maxed: true,
    };
  }
  const span = next.at - tier.at;
  const pct = Math.max(0, Math.min(100, Math.round(((safe - tier.at) / span) * 100)));
  return {
    xp: safe,
    level: tier.level,
    title: tier.title,
    at: tier.at,
    nextAt: next.at,
    toNext: next.at - safe,
    pct,
    maxed: false,
  };
}

/** 本局得分 → 默契值。完成一局保底 10，单局得分最多折算 300。 */
export function bondXpForScore(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 10;
  return 10 + Math.min(300, Math.round(score));
}

export interface MokoBondRecord {
  xp: number;
  plays: number;
}

export function mokoBondKey(mokoKey: string): string {
  return MOKO_BOND_PREFIX + mokoKey;
}

/** 读某只萌可的默契记录；无记录/损坏/SSR 一律返回 0。 */
export function getMokoBond(mokoKey: string): MokoBondRecord {
  if (typeof window === 'undefined') return { xp: 0, plays: 0 };
  try {
    const raw = localStorage.getItem(mokoBondKey(mokoKey));
    if (!raw) return { xp: 0, plays: 0 };
    const parsed = JSON.parse(raw) as Partial<MokoBondRecord>;
    const xp = Number(parsed.xp);
    const plays = Number(parsed.plays);
    return {
      xp: Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0,
      plays: Number.isFinite(plays) && plays > 0 ? Math.floor(plays) : 0,
    };
  } catch {
    return { xp: 0, plays: 0 };
  }
}

function writeMokoBond(mokoKey: string, rec: MokoBondRecord) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(mokoBondKey(mokoKey), JSON.stringify(rec));
  } catch {
    /* 存储不可用（隐私模式/配额满）时静默，不影响游戏 */
  }
}

export interface MokoBondUpdate {
  before: MokoBondStatus;
  after: MokoBondStatus;
  gained: number;
  leveledUp: boolean;
}

/** 一局结束后累加默契值，返回升级前后的状态。 */
export function addMokoBond(mokoKey: string, gained: number): MokoBondUpdate {
  const rec = getMokoBond(mokoKey);
  const add = Number.isFinite(gained) && gained > 0 ? Math.round(gained) : 0;
  const before = bondStatus(rec.xp);
  const next = { xp: rec.xp + add, plays: rec.plays + 1 };
  writeMokoBond(mokoKey, next);
  const after = bondStatus(next.xp);
  return { before, after, gained: add, leveledUp: after.level > before.level };
}

/**
 * 用服务端台账补默契值（换设备 / 清缓存后等级不归零）。
 *
 * 只增不减：服务端看得更远，但本机刚打完、台账还没被下一次拉取看到的那一局
 * 也可能更高，所以这里不接受「变小」。返回写回后的累计值（未提升时返回原值）。
 */
export function setMokoBondXp(mokoKey: string, xp: number): number {
  const rec = getMokoBond(mokoKey);
  const target = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  if (target <= rec.xp) return rec.xp;
  writeMokoBond(mokoKey, { xp: target, plays: rec.plays });
  return target;
}
export type MokoMood = 'idle' | 'correct' | 'wrong' | 'combo' | 'low' | 'bless';

const CHEERS: Record<Exclude<MokoMood, 'idle'>, readonly string[]> = {
  correct: [
    '好厉害！{name}都看呆啦～',
    '答对啦！{name}给你比个心 💕',
    '就是这个！{name}的魔法又亮了一格 ✨',
    '太棒了，再来一题？{name}陪着你！',
  ],
  wrong: [
    '没关系，{name}陪你再想一想～',
    '差一点点！深呼吸，{name}相信你～',
    '这题先记下，下一题我们赢回来！',
  ],
  combo: ['连对 {streak} 题！{name}的能量满格啦 ⚡', '{streak} 连击！{name}为你转圈圈～'],
  low: ['电量快见底啦，{name}把勇气分给你！', '别慌，{name}在呢，稳住下一题！'],
  bless: ['能量注入！{name}的祝福来啦 ⚡', '接住{name}的星光，再战一题！'],
};

/**
 * 萌可的反应台词（确定性挑选：同一 seed 永远同一句，避免渲染抖动）。
 * mood='idle' 返回空串，由调用方回落到萌可的自我介绍 line。
 */
export function mokoCheer(mood: MokoMood, name: string, seed = 0, streak = 0): string {
  if (mood === 'idle') return '';
  const pool = CHEERS[mood];
  const raw = pool[Math.abs(Math.floor(seed)) % pool.length];
  return raw.replace(/\{name\}/g, name).replace(/\{streak\}/g, String(streak));
}

export const MOKO_BOND_TIER_COUNT = MOKO_BOND_TIERS.length;
