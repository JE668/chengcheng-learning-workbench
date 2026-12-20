// 💞 捕捉之后的关系培养：捉到即记一份「初识默契」，每天在小屋点萌可打招呼 +10。
// 与 moko-bond.ts 共用同一份本地记录（cc:mokoBond:v1:<mokoKey>），游戏里攒的默契也累计在这里。
import {
  addMokoBond,
  bondStatus,
  getMokoBond,
  type MokoBondRecord,
  type MokoBondStatus,
} from './moko-bond';

/** 第一次捕捉到它：初识之礼 +60 默契（从 Lv.1 初识伙伴起步） */
export const BOND_CAPTURE_XP = 60;
/** 每天第一次在小屋点它打招呼：+10 默契 */
export const BOND_GREET_XP = 10;
export const GREET_PREFIX = 'cc:mokoGreet:v1:';
export const CAPTURE_GIFT_PREFIX = 'cc:mokoCaptureGift:v1:';

/** 本地日期 YYYY-MM-DD（不用 UTC，免得晚上 8 点后「今天」就变了） */
export function localDayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function readFlag(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function writeFlag(key: string, value: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 存储不可用静默 */
  }
}

export interface BondGift {
  before: MokoBondStatus;
  after: MokoBondStatus;
  gained: number;
  leveledUp: boolean;
}

/** 捕捉成功后的初识之礼：同一只萌可只记一次（重复捕捉/离线重放不会重复加） */
export function grantCaptureBond(mokoKey: string): BondGift | null {
  if (!mokoKey) return null;
  if (readFlag(CAPTURE_GIFT_PREFIX + mokoKey)) return null;
  const u = addMokoBond(mokoKey, BOND_CAPTURE_XP);
  writeFlag(CAPTURE_GIFT_PREFIX + mokoKey, '1');
  return { before: u.before, after: u.after, gained: u.gained, leveledUp: u.leveledUp };
}

/** 上次在小屋和它打招呼是哪天（没打过返回空串） */
export function lastGreetDay(mokoKey: string): string {
  return readFlag(GREET_PREFIX + mokoKey);
}

export interface GreetResult {
  /** 这次实际加到的默契（今天已经打过招呼就是 0） */
  gained: number;
  greeted: boolean;
  bond: MokoBondStatus;
  record: MokoBondRecord;
}

/** 每日打招呼：同一天同一只萌可只加一次，重复点只是再听听它的声音 */
export function greetMoko(mokoKey: string, day: string = localDayKey()): GreetResult {
  const rec = getMokoBond(mokoKey);
  if (!mokoKey || lastGreetDay(mokoKey) === day) {
    return { gained: 0, greeted: false, bond: bondStatus(rec.xp), record: rec };
  }
  writeFlag(GREET_PREFIX + mokoKey, day);
  const u = addMokoBond(mokoKey, BOND_GREET_XP);
  return {
    gained: u.gained,
    greeted: true,
    bond: u.after,
    record: getMokoBond(mokoKey),
  };
}
