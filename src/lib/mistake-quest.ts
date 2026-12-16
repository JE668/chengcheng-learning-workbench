/**
 * 错题闯关的纯规则层（Game-Anything 风格：规则与视图分离、确定性种子）。
 *
 * 设计：错题本里今天到期的错题，就是这一局的题。选项由「正确答案 + 上次错答 +
 * 其它错题的答案」组成，再用当天种子确定性洗牌——同一天同一套题，选项顺序
 * 永远相同（孩子不会因为刷新页面而看到选项跳位）。
 *
 * 本文件不碰 DOM / localStorage / Math.random，可单测、可复现。
 */
import { judgeAnswer, makeRng } from './ga-engine';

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
 * 一局最多 10 题：答满全对最高 15+20+…+60 + 20（全对奖励）= 395 分；
 * 还有到期错题就再闯一局（服务端按快照重放算分，不再有客户端上报与截断）。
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
/** 发给客户端的题面：不含 answer / wrong（作答后由服务端判定并揭晓）。 */
export type QuestPublicQuestion = Omit<QuestQuestion, 'answer' | 'wrong'>;

/** 把一条到期错题（数据库原始行）整理成规则层的输入形状。 */
export function toQuestMistakeSource(row: Record<string, unknown>): QuestMistakeSource {
  return {
    id: Number(row.id),
    subject: String(row.subject ?? ''),
    kind: row.kind == null ? null : String(row.kind),
    prompt: String(row.prompt ?? ''),
    answer: String(row.answer ?? ''),
    wrong: row.wrong == null ? null : String(row.wrong),
    source_module: row.source_module == null ? null : String(row.source_module),
  };
}

/** 去掉答案与上次错答，只把题面与选项发给客户端。 */
export function toQuestPublicQuestion(q: QuestQuestion): QuestPublicQuestion {
  return {
    id: q.id,
    subject: q.subject,
    kind: q.kind,
    prompt: q.prompt,
    options: q.options,
    sourceModule: q.sourceModule,
  };
}

export interface QuestReplayResult {
  score: number;
  streak: number;
  correct: number;
  total: number;
}

/**
 * 服务端权威重放：从开局快照题目 + 按题序的作答选项重新算分。
 * 口径与 useGaRun + MISTAKE_QUEST_RUN 一致；答满且全对再加 MISTAKE_QUEST_PERFECT_BONUS。
 * 返回 null = 流水不合法（长度超出 / 选项非字符串或不在该题选项里）。
 */
export function verifyMistakeQuest(
  questions: readonly QuestQuestion[],
  actions: readonly unknown[]
): QuestReplayResult | null {
  if (!Array.isArray(actions) || actions.length > questions.length) return null;
  let streak = 0;
  let score = 0;
  let correct = 0;
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    const q = questions[i];
    if (!q || typeof action !== 'string' || !q.options.includes(action)) return null;
    const ok = action === q.answer;
    const r = judgeAnswer({
      ok: ok ? 'correct' : 'wrong',
      streak,
      base: MISTAKE_QUEST_RUN.base,
      bonusPerStreak: MISTAKE_QUEST_RUN.bonusPerStreak,
    });
    streak = r.streak;
    score += r.scoreDelta;
    if (ok) correct += 1;
  }
  if (questions.length > 0 && actions.length === questions.length && correct === questions.length) {
    score += MISTAKE_QUEST_PERFECT_BONUS;
  }
  return { score, streak, correct, total: actions.length };
}
