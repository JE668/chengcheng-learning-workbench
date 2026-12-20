'use client';

// 今日三关接力：一天三关，三科各一关，跑完发一枚徽章。
//
// 为什么要「按天定」而不是随机：孩子今天点进来看到的路线，和晚上再点进来看到的
// 必须是同一条，否则进度对不上。所以路线只由日期字符串决定（hash(day)），
// 不读 Math.random、不读时钟之外的任何东西，同一天永远同一套关卡。

export interface QuestGame {
  id: string;
  title: string;
  subject: string;
  mokoKey: string;
  levels: { name: string; tag: string }[];
}

export interface QuestStage {
  index: number;
  gameId: string;
  title: string;
  subject: string;
  mokoKey: string;
  /** 这个游戏有几档，用于在卡片上写「3 档」 */
  levels: number;
}

export const QUEST_SUBJECTS = ['语文', '数学', '科学', '英语'] as const;
export const QUEST_STAGE_COUNT = 3;
const STORE_KEY = 'cc:quest:v1';

/** 本地日期（不是 UTC）：跨时区、跨零点都要按孩子眼前的日历算 */
export function dayKey(at: Date = new Date()): string {
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, '0');
  const d = String(at.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

/** FNV-1a：同一个字符串永远同一个数，用来把日期摊到关卡表上 */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 排出某一天的路线。
 * - 只从 QUEST_SUBJECTS 里选，且按 id 排序后再取，保证和 moko.ts 的顺序无关；
 * - 起头学科由 hash(day) 决定，往后连取三科 → 相邻两天不会撞成同一套；
 * - 每个学科内部由 hash(day + ':' + subject) 决定。
 */
export function buildQuest(day: string, list: readonly QuestGame[]): QuestStage[] {
  const pools = new Map<string, QuestGame[]>();
  const sorted = [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const g of sorted) {
    if (!(QUEST_SUBJECTS as readonly string[]).includes(g.subject)) continue;
    const pool = pools.get(g.subject);
    if (pool) pool.push(g);
    else pools.set(g.subject, [g]);
  }
  const subjects = QUEST_SUBJECTS.filter((s) => (pools.get(s)?.length ?? 0) > 0);
  if (subjects.length === 0) return [];
  const start = hash(day) % subjects.length;
  const stages: QuestStage[] = [];
  for (let i = 0; i < Math.min(QUEST_STAGE_COUNT, subjects.length); i++) {
    const subject = subjects[(start + i) % subjects.length];
    const pool = pools.get(subject) as QuestGame[];
    const pick = pool[hash(day + ':' + subject) % pool.length];
    stages.push({
      index: i,
      gameId: pick.id,
      title: pick.title,
      subject,
      mokoKey: pick.mokoKey,
      levels: pick.levels.length,
    });
  }
  return stages;
}

export function questLink(gameId: string, day: string, index: number): string {
  return '/games/' + gameId + '?quest=' + index + '&day=' + day;
}

interface QuestStore {
  days: Record<string, number[]>;
  badges: string[];
}

function emptyStore(): QuestStore {
  return { days: {}, badges: [] };
}

function readStore(): QuestStore {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<QuestStore>;
    const days: Record<string, number[]> = {};
    if (parsed && typeof parsed.days === 'object' && parsed.days) {
      for (const [k, v] of Object.entries(parsed.days)) {
        if (Array.isArray(v)) days[k] = v.filter((n) => typeof n === 'number');
      }
    }
    const badges = Array.isArray(parsed.badges)
      ? parsed.badges.filter((b) => typeof b === 'string')
      : [];
    return { days, badges };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: QuestStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* 隐私模式下写不进去，进度就只在这一次会话里 */
  }
}

/** 这一天已经跑完第几关（0 起，升序） */
export function loadQuestDone(day: string): number[] {
  const done = readStore().days[day] ?? [];
  return [...new Set(done)].sort((a, b) => a - b);
}

export function markQuestStage(day: string, index: number): number[] {
  const store = readStore();
  const done = new Set(store.days[day] ?? []);
  done.add(index);
  const next = [...done].sort((a, b) => a - b);
  store.days[day] = next;
  if (next.length >= QUEST_STAGE_COUNT && !store.badges.includes(day)) store.badges.push(day);
  writeStore(store);
  return next;
}

export function questComplete(day: string): boolean {
  return loadQuestDone(day).length >= QUEST_STAGE_COUNT;
}

/** 一共拿过几枚「三关跑完」的徽章 */
export function questBadgeCount(): number {
  return readStore().badges.length;
}

/** 路线里第一个没跑的关卡下标，全跑完返回 -1 */
export function nextQuestIndex(done: number[]): number {
  for (let i = 0; i < QUEST_STAGE_COUNT; i++) if (!done.includes(i)) return i;
  return -1;
}
