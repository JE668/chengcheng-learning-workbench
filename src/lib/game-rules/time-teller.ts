/**
 * 时间问答（time-teller）—— 规则层
 *
 * 知识点：人教版低年级《认识时间》——把「几点几分」排成一天里的先后顺序，
 * 并练习把中文读法（七点半 / 九点零五分）翻译成时刻。
 *
 * 玩法骨架参考 Game-Anything 的排序 / 装配类：
 * 每一轮给出几张「事件卡」（每张写着时刻 + 事件），孩子要**按时间先后依次点卡**，
 * 点对了卡片就飞到时间轴的下一格，点错了卡片抖一下并掉一格沙漏。
 * 沙漏掉光这一局就结束；一轮里一次都没点错额外给「完美排序」奖励。
 *
 * 纯函数：不碰 Math.random / Date / DOM，服务端可用同一种子重放。
 */
import { makeRng } from '@/lib/ga-engine';
import { spokenTime } from '@/lib/game-rules/clock-shop';

type Rng = ReturnType<typeof makeRng>;

export interface TellerEvent {
  label: string;
  emoji: string;
  /** 允许出现的小时区间（含两端） */
  from: number;
  to: number;
}

/** 一天里的小事，按「早上 / 中午 / 下午 / 晚上」分成四段 */
export const TELLER_EVENTS: TellerEvent[] = [
  { label: '起床', emoji: '🛏️', from: 6, to: 7 },
  { label: '刷牙', emoji: '🪥', from: 6, to: 8 },
  { label: '吃早饭', emoji: '🥣', from: 7, to: 8 },
  { label: '背书包上学', emoji: '🎒', from: 7, to: 8 },
  { label: '上早读', emoji: '📖', from: 7, to: 9 },
  { label: '上第一节课', emoji: '✏️', from: 8, to: 10 },
  { label: '做课间操', emoji: '🤸', from: 9, to: 11 },
  { label: '上美术课', emoji: '🎨', from: 9, to: 11 },
  { label: '吃午饭', emoji: '🍚', from: 11, to: 13 },
  { label: '午睡', emoji: '😴', from: 12, to: 14 },
  { label: '上体育课', emoji: '⚽', from: 13, to: 16 },
  { label: '放学回家', emoji: '🏫', from: 15, to: 17 },
  { label: '写作业', emoji: '📝', from: 16, to: 19 },
  { label: '吃晚饭', emoji: '🍜', from: 17, to: 19 },
  { label: '读绘本', emoji: '📚', from: 18, to: 21 },
  { label: '洗澡', emoji: '🛁', from: 19, to: 21 },
  { label: '刷牙睡觉', emoji: '🌙', from: 20, to: 22 },
];

export interface TellerCard {
  id: string;
  /** 事件名 */
  label: string;
  emoji: string;
  hour: number;
  minute: number;
}

export interface TellerRound {
  /** 这一轮的卡片（按时间先后排好，用于生成答案） */
  cards: TellerCard[];
  /** 卡片架：乱序的卡片 id，孩子要从这里依次挑 */
  rack: string[];
  prompt: string;
}

export interface TellerLevelConfig {
  name: string;
  title: string;
  tag: string;
  /** 排几轮 */
  goal: number;
  /** 每轮几张卡 */
  size: number;
  /** 沙漏（错一次掉一格，掉光即结束） */
  sand: number;
  /** 允许出现的分钟 */
  minutes: number[];
  /** 大师档：卡上写中文读法（七点半）而不是数字（7:30） */
  spoken: boolean;
}

export const TELLER_LEVELS: TellerLevelConfig[] = [
  {
    name: '学徒',
    title: '报时学徒',
    tag: '3 轮 · 4 张卡 · 整点与半点',
    goal: 3,
    size: 4,
    sand: 8,
    minutes: [0, 30],
    spoken: false,
  },
  {
    name: '巧匠',
    title: '报时巧匠',
    tag: '4 轮 · 5 张卡 · 一刻与三刻',
    goal: 4,
    size: 5,
    sand: 9,
    minutes: [0, 15, 30, 45],
    spoken: false,
  },
  {
    name: '大师',
    title: '报时大师',
    tag: '5 轮 · 6 张卡 · 中文读法',
    goal: 5,
    size: 6,
    sand: 9,
    minutes: [0, 5, 15, 30, 45, 55],
    spoken: true,
  },
];

export const TELLER_BASE_SCORE = 12;
export const TELLER_STREAK_BONUS = 2;
export const TELLER_PERFECT_BONUS = 8;
export const TELLER_WIN_SAND_BONUS = 9;

export function normalizeTellerLevel(level?: number): 1 | 2 | 3 {
  const n = Math.trunc(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return n as 1 | 2 | 3;
}

export function tellerConfig(level?: number): TellerLevelConfig {
  return TELLER_LEVELS[normalizeTellerLevel(level) - 1];
}

/** 时刻在一天里的分钟数，用来比较先后 */
export function minutesOfDay(hour: number, minute: number): number {
  return hour * 60 + minute;
}

/** 卡片上的显示文本：大师档写中文读法 */
export function cardText(card: TellerCard, spoken: boolean): string {
  if (!spoken) {
    return card.hour + ':' + String(card.minute).padStart(2, '0');
  }
  return spokenTime(card.hour, card.minute);
}

/** 一天里的时段名 */
export function periodOf(hour: number): string {
  if (hour < 11) return '早上';
  if (hour < 13) return '中午';
  if (hour < 18) return '下午';
  return '晚上';
}

export function tellerCard(round: TellerRound, id: string): TellerCard | undefined {
  return round.cards.find((c) => c.id === id);
}

/** 按时间先后排好的卡片 id 序列 */
export function sortedIds(round: TellerRound): string[] {
  return round.cards
    .slice()
    .sort((a, b) => minutesOfDay(a.hour, a.minute) - minutesOfDay(b.hour, b.minute))
    .map((c) => c.id);
}

export function buildTellerRun(seed: number, level?: number): TellerRound[] {
  const cfg = tellerConfig(level);
  const rng: Rng = makeRng(seed >>> 0 || 1);
  const rounds: TellerRound[] = [];
  let serial = 0;
  for (let r = 0; r < cfg.goal; r += 1) {
    const cards: TellerCard[] = [];
    const usedTimes = new Set<number>();
    const events = rng.shuffle(TELLER_EVENTS);
    let guard = 0;
    while (cards.length < cfg.size && guard < 400) {
      guard += 1;
      const ev = events[guard % events.length];
      const hour = rng.int(ev.from, ev.to);
      const minute = rng.pick(cfg.minutes);
      const key = minutesOfDay(hour, minute);
      if (usedTimes.has(key)) continue;
      usedTimes.add(key);
      serial += 1;
      cards.push({
        id: 't' + serial,
        label: ev.label,
        emoji: ev.emoji,
        hour,
        minute,
      });
    }
    cards.sort((a, b) => minutesOfDay(a.hour, a.minute) - minutesOfDay(b.hour, b.minute));
    rounds.push({
      cards,
      rack: rng.shuffle(cards.map((c) => c.id)),
      prompt:
        '第 ' +
        (r + 1) +
        ' 轮：按一天的先后顺序，从最早的时刻开始依次点卡片。' +
        (cfg.spoken ? '这一轮卡片写的是中文读法，先把它翻译成时刻。' : ''),
    });
  }
  return rounds;
}
