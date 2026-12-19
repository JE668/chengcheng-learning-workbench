/**
 * 🎮 萌可闯关（每日一练）的规则层 —— 参考 HKUDS/Game-Anything 的「规则与视图分离」。
 *
 * 每日一练和 45 个小游戏最大的不同：**题目由服务端每天生成**（孩子不能靠背答案），
 * 所以这里不追求「同种子复跑同一局」；GA 的确定性落在另一半——
 * 「给定今天的题和交上来的答案，分数/电量/连击/三站成绩必须能原样算回来」。
 *
 * 于是页面与 submitPractice 共用本文件：
 *   - 页面：答一题就调一次 judgeAnswer 的等价规则，HUD 立即变化（即时反馈）；
 *   - 服务端：交卷时用 replayQuest 把整局重放一遍，得到**权威分数**再回传。
 * 两边口径一致，客户端改分数也骗不过去（规则在服务端有第二份执行）。
 */

export type QuestSubject = '语文' | '数学' | '英语';
export type QuestStationKey = 'chinese' | 'math' | 'english';

/* ----------------------------- 关卡（三站） ----------------------------- */

export interface QuestStationMeta {
  key: QuestStationKey;
  name: QuestSubject;
  icon: string;
  grad: string;
}

/** 三科即三站，顺序固定：语文 → 数学 → 英语（与报告卡一致）。 */
export const QUEST_STATION_META: QuestStationMeta[] = [
  { key: 'chinese', name: '语文', icon: '📖', grad: 'from-moko-pink to-moko-rose' },
  { key: 'math', name: '数学', icon: '🔢', grad: 'from-moko-blue to-sky-400' },
  { key: 'english', name: '英语', icon: '🔤', grad: 'from-moko-yellow to-amber-300' },
];

export function stationOfSubject(subject: string): QuestStationKey {
  if (subject === '数学') return 'math';
  if (subject === '英语') return 'english';
  return 'chinese';
}

export interface QuestItem {
  /** 正确答案的下标 */
  answer: number;
  subject: string;
  /** 是否计入通过判定（错题重练为 false，与 submitPractice 口径一致） */
  graded?: boolean;
}

export interface QuestStation {
  key: QuestStationKey;
  name: QuestSubject;
  icon: string;
  grad: string;
  /** 该站题目下标（只含计分题） */
  indexes: number[];
  total: number;
}

/** 把今天的题按学科切成三站；没有题的站不出现（避免空站占位）。 */
export function questStations(items: QuestItem[]): QuestStation[] {
  return QUEST_STATION_META.map((meta) => {
    const indexes: number[] = [];
    items.forEach((item, i) => {
      if (item.graded === false) return;
      if (stationOfSubject(item.subject) === meta.key) indexes.push(i);
    });
    return {
      key: meta.key,
      name: meta.name,
      icon: meta.icon,
      grad: meta.grad,
      indexes,
      total: indexes.length,
    };
  }).filter((station) => station.total > 0);
}

/* ----------------------------- 资源与计分 ----------------------------- */

/** 满格电量：与「计算挑战」「每日一练 HUD」同口径 */
export const QUEST_BATTERY_MAX = 10;
/** 答对基础分 */
export const QUEST_BASE_SCORE = 10;
/** 连击奖励：连击 ≥2 时每多一连 +5（与 ga-engine.judgeAnswer 默认值一致） */
export const QUEST_STREAK_BONUS = 5;
/** 答对回 0.5 格电 */
export const QUEST_REGEN_CORRECT = 0.5;
/** 连击 ≥3 时答对回 1 格电（「手感热起来」） */
export const QUEST_REGEN_HOT = 1;
export const QUEST_HOT_STREAK = 3;
/** 通过门槛：答对 ≥80%（向上取整，允许错 1~2 题） */
export const QUEST_PASS_RATE = 0.8;

/** 与 daily-practice/types.passThreshold 同口径，但本文件不依赖它（保持纯函数可独立引用） */
export function questPassed(correct: number, total: number): boolean {
  if (total <= 0) return false;
  return correct >= Math.ceil(total * QUEST_PASS_RATE);
}

/** 一次作答的规则结算（与页面即时 HUD、服务端重放共用） */
export function judgeQuestAnswer(ok: boolean, streak: number) {
  if (!ok) return { streak: 0, delta: 0, regen: 0 };
  const nextStreak = streak + 1;
  const delta = QUEST_BASE_SCORE + (nextStreak >= 2 ? QUEST_STREAK_BONUS * (nextStreak - 1) : 0);
  const regen = nextStreak >= QUEST_HOT_STREAK ? QUEST_REGEN_HOT : QUEST_REGEN_CORRECT;
  return { streak: nextStreak, delta, regen };
}

function clampBattery(value: number): number {
  return Math.max(0, Math.min(QUEST_BATTERY_MAX, value));
}

export interface QuestStep {
  /** 题号（0 起，与 questions 下标一致） */
  index: number;
  station: QuestStationKey;
  ok: boolean;
  streak: number;
  delta: number;
  /** 结算后剩余电量 */
  battery: number;
}

export interface QuestStationResult {
  key: QuestStationKey;
  name: QuestSubject;
  icon: string;
  total: number;
  correct: number;
  passed: boolean;
}

export interface QuestReplay {
  steps: QuestStep[];
  score: number;
  streak: number;
  maxStreak: number;
  battery: number;
  /** 计分题答对数 / 计分题总数（错题重练不计入） */
  correct: number;
  total: number;
  stations: QuestStationResult[];
  /** 通过的站数 */
  cleared: number;
}

/**
 * 重放一整局：按题序结算，未作答（-1/undefined/越界）跳过、不扣电。
 * 服务端交卷时调用它得到权威分数；页面也用同一函数校验自己的即时账。
 */
export function replayQuest(answers: number[], items: QuestItem[]): QuestReplay {
  const stations = questStations(items);
  const steps: QuestStep[] = [];
  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let battery = QUEST_BATTERY_MAX;
  let correct = 0;
  let total = 0;
  const perStation = new Map<QuestStationKey, { total: number; correct: number }>();
  for (const station of stations) perStation.set(station.key, { total: station.total, correct: 0 });

  items.forEach((item, index) => {
    const station = stationOfSubject(item.subject);
    const graded = item.graded !== false;
    if (graded) total += 1;
    const raw = answers[index];
    if (typeof raw !== 'number' || raw < 0) return; // 未作答：不结算、不耗电
    const ok = raw === item.answer;
    const judged = judgeQuestAnswer(ok, streak);
    streak = judged.streak;
    maxStreak = Math.max(maxStreak, streak);
    score += judged.delta;
    battery = clampBattery(battery - 1 + judged.regen);
    if (graded && ok) {
      correct += 1;
      const bucket = perStation.get(station);
      if (bucket) bucket.correct += 1;
    }
    steps.push({ index, station, ok, streak, delta: judged.delta, battery });
  });

  const stationResults: QuestStationResult[] = stations.map((station) => {
    const bucket = perStation.get(station.key) ?? { total: station.total, correct: 0 };
    return {
      key: station.key,
      name: station.name,
      icon: station.icon,
      total: bucket.total,
      correct: bucket.correct,
      passed: questPassed(bucket.correct, bucket.total),
    };
  });

  return {
    steps,
    score,
    streak,
    maxStreak,
    battery,
    correct,
    total,
    stations: stationResults,
    cleared: stationResults.filter((station) => station.passed).length,
  };
}
