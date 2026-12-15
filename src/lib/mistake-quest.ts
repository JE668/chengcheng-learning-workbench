/**
 * 错题闯关的纯规则层（Game-Anything 风格：规则与视图分离、确定性种子）。
 *
 * 设计：错题本里今天到期的错题，就是这一局的题。选项由「正确答案 + 上次错答 +
 * 其它错题的答案」组成，再用当天种子确定性洗牌——同一天同一套题，选项顺序
 * 永远相同（孩子不会因为刷新页面而看到选项跳位）。
 *
 * 本文件不碰 DOM / localStorage / Math.random，可单测、可复现。
 */
import { makeRng } from './ga-engine';

export const MISTAKE_QUEST_GAME_ID = 'mistake-quest';

/** 一局的电量/计分参数（与 useGaRun 的参数同形，组件直接展开传入）。 */
export const MISTAKE_QUEST_RUN = {
  maxBattery: 10,
  regen: 0.8,
  base: 15,
  bonusPerStreak: 5,
} as const;

/** 全对通关的额外奖励分。 */
export const MISTAKE_QUEST_PERFECT_BONUS = 20;

/**
 * 一局最多 10 题：最多 500 分——正好落在服务端单局上限 MAX_GAME_SCORE=500 以内，
 * 不会出现「本局得分 900 / 实发 500」的显示落差；还有到期错题就再闯一局。
 */
export const MISTAKE_QUEST_MAX_QUESTIONS = 10;

export interface QuestMistakeSource {
  id: number;
  subject: string;
  kind?: string | null;
  prompt: string;
  answer: string;
  wrong?: string | null;
  source_module?: string | null;
}

export interface QuestQuestion {
  id: number;
  subject: string;
  kind: string;
  prompt: string;
  answer: string;
  options: string[];
  wrong: string | null;
  sourceModule: string | null;
}

/** 字符串哈希（FNV-1a，32 位）→ 当天种子：同一天同一套题永远同一个选项顺序。 */
export function questSeed(day: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) {
    h ^= day.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function normalize(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * 给一道错题构造最多 4 个选项：正确答案 + 上次错答 + 其它错题答案补位，再按种子洗牌。
 * 干扰项只取「有内容的字符串」，去重，且永远不会把正确答案重复放进选项。
 */
export function questOptions(
  item: QuestMistakeSource,
  others: readonly QuestMistakeSource[],
  rngSeed: number
): string[] {
  const answer = normalize(item.answer);
  const seen = new Set<string>([answer]);
  const distractors: string[] = [];
  const add = (value: string | null | undefined) => {
    if (distractors.length >= 3) return;
    const v = normalize(value);
    if (!v || seen.has(v)) return;
    seen.add(v);
    distractors.push(v);
  };
  add(item.wrong);
  // 同科其它错题的答案优先做干扰项，不够再拿其他学科的答案补
  for (const o of others) if (o.subject === item.subject) add(o.answer);
  for (const o of others) add(o.answer);
  // 还不够 4 个选项时，再用其它错题的上次错答补位
  for (const o of others) add(o.wrong);
  return makeRng(rngSeed).shuffle([answer, ...distractors]);
}

/** 把今天的到期错题构造成一局闯关的题目列表（顺序沿用错题本的到期顺序）。 */
export function buildQuest(items: readonly QuestMistakeSource[], seed: number): QuestQuestion[] {
  return items.slice(0, MISTAKE_QUEST_MAX_QUESTIONS).map((item) => ({
    id: item.id,
    subject: item.subject,
    kind: item.kind ?? '',
    prompt: item.prompt,
    answer: normalize(item.answer),
    options: questOptions(
      item,
      items.filter((x) => x.id !== item.id),
      (seed ^ Math.imul(Number(item.id) || 0, 0x9e3779b1)) >>> 0
    ),
    wrong: item.wrong ?? null,
    sourceModule: item.source_module ?? null,
  }));
}
