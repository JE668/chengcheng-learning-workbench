/**
 * 🏁 萌可闯关（每日一练）的关卡规则层。
 *
 * 纯函数 + 常量，**不 import 任何 React / DOM / 服务端模块**，
 * 页面即时 HUD 与服务端重放读同一份规则（GA 的「规则是纯函数」）。
 *
 * 设计口径：
 *  · 今天的题按 3 题一段切成 6 关，第 i 关 = 下标 i*3 .. i*3+2；
 *  · 每关 3 点勇气，答错扣 1 点，扣完本关重来 —— **重来不扣任何东西**，
 *    打卡只看最后交卷的成绩，所以「重来」是孩子的第二次机会而不是惩罚；
 *  · 一关 3 题首答全对得 3 星，对 2 题 2 星，通关保底 1 星。
 */

import type { Subject } from '../types';

/** 每关题数 */
export const STAGE_SIZE = 3;
/** 每关勇气（答错一次扣一格） */
export const STAGE_COURAGE = 3;
/** 一关首答全对的额外奖励分（与 ga-engine 的 +10/题同源叠加） */
export const STAGE_PERFECT_BONUS = 6;
/** 六关全通（打完一整局）的额外奖励分 */
export const RUN_CLEAR_BONUS = 12;

export interface DailyStageDef {
  key: string;
  name: string;
  icon: string;
  grad: string;
  subject: Subject;
  /** 一句话玩法提示，显示在关卡卡与 HUD 上 */
  tip: string;
}

/** 六关主题。顺序与 generateQuestions 的出题顺序严格对应（见 lib/daily-practice/index.ts） */
export const DAILY_STAGES: DailyStageDef[] = [
  {
    key: 'pinyin',
    name: '拼音森林',
    icon: '🔤',
    grad: 'from-rose-400 to-pink-500',
    subject: '语文',
    tip: '听声音、辨声调',
  },
  {
    key: 'words',
    name: '字词温泉',
    icon: '📜',
    grad: 'from-fuchsia-400 to-purple-500',
    subject: '语文',
    tip: '读懂意思再选',
  },
  {
    key: 'calc',
    name: '算术矿山',
    icon: '🔢',
    grad: 'from-sky-400 to-blue-500',
    subject: '数学',
    tip: '一口气算到底',
  },
  {
    key: 'story',
    name: '应用城堡',
    icon: '🏰',
    grad: 'from-emerald-400 to-teal-500',
    subject: '数学',
    tip: '先想清楚再下笔',
  },
  {
    key: 'english',
    name: '单词集市',
    icon: '🛒',
    grad: 'from-amber-400 to-orange-500',
    subject: '英语',
    tip: '听一听，选一选',
  },
  {
    key: 'boss',
    name: '萌可王座',
    icon: '👑',
    grad: 'from-violet-500 to-indigo-600',
    subject: '语文',
    tip: '错题和难题一起来',
  },
];

/** 旧存档（按学科平铺的题组）回退成关卡时用的图标与配色 */
const SUBJECT_LOOK: Record<Subject, { icon: string; grad: string }> = {
  语文: { icon: '📖', grad: 'from-rose-400 to-pink-500' },
  数学: { icon: '🔢', grad: 'from-sky-400 to-blue-500' },
  英语: { icon: '🔤', grad: 'from-amber-400 to-orange-500' },
};

export interface StagePlan extends DailyStageDef {
  /** 本关在 questions 数组里的下标（按闯关顺序排列） */
  indexes: number[];
  /** true = 旧存档回退出来的关卡（题数可能不是 3） */
  legacy: boolean;
}

/**
 * 把今天的题切成关卡。
 *
 * · 新题组（6 关 × 3 题）：直接按 DAILY_STAGES 的顺序切，题型主题与关卡名对齐；
 * · 旧题组（例如 25 题的平铺题组）：按学科分组、每 3 题一关，保证当天也能玩完。
 */
export function buildStages(questions: { subject: Subject }[]): StagePlan[] {
  const total = questions.length;
  const uniform = total === DAILY_STAGES.length * STAGE_SIZE;
  if (uniform) {
    return DAILY_STAGES.map((def, k) => ({
      ...def,
      indexes: [k * STAGE_SIZE, k * STAGE_SIZE + 1, k * STAGE_SIZE + 2],
      legacy: false,
    }));
  }

  const plans: StagePlan[] = [];
  (['语文', '数学', '英语'] as Subject[]).forEach((subject) => {
    const indexes = questions.map((q, i) => (q.subject === subject ? i : -1)).filter((i) => i >= 0);
    for (let c = 0; c < indexes.length; c += STAGE_SIZE) {
      const look = SUBJECT_LOOK[subject];
      plans.push({
        key: 'legacy-' + plans.length,
        name: subject + '第' + (Math.floor(c / STAGE_SIZE) + 1) + '关',
        icon: look.icon,
        grad: look.grad,
        subject,
        tip: '把这一关的题做完',
        indexes: indexes.slice(c, c + STAGE_SIZE),
        legacy: true,
      });
    }
  });
  return plans;
}

/** 一关首答答对几题 → 几颗星（通关保底 1 星） */
export function starsFor(correct: number, total = STAGE_SIZE): 1 | 2 | 3 {
  if (total <= 0) return 1;
  if (correct >= total) return 3;
  if (correct >= total - 1) return 2;
  return 1;
}

/** 一关是否过关：允许错 1 题（3 题对 2 题即过） */
export function stageCleared(correct: number, total = STAGE_SIZE): boolean {
  if (total <= 0) return false;
  return correct >= Math.max(1, total - 1);
}

/** 一整局是否打完：每关都过关 */
export function runCleared(cleared: boolean[]): boolean {
  return cleared.length > 0 && cleared.every(Boolean);
}

/** 今日一共几道题（按关卡长度求和，旧存档也能算对） */
export function stageQuestionCount(stages: StagePlan[]): number {
  return stages.reduce((sum, s) => sum + s.indexes.length, 0);
}
