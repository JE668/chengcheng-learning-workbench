/**
 * 🗺️ 拼音闯关的关卡规则（纯函数：不读 React、不读 DOM、不读时间）。
 *
 * 原来这里是「一周集训」：周一练卷一、周六模拟考，孩子哪天有事就断档。
 * GA 改造后换成闯关：五关（= 五份卷）依次解锁，每关三扇门
 * （👂 听辨 / 🧩 拼词 / 🔥 擂台），三扇门各拿到 ≥1 星才算这一关过关。
 * 进度只来自 localStorage 的成绩台账（runs），本模块不写任何状态。
 */
import { PAPERS, type Paper } from './data';
import type { PqProgress, RunMode } from './storage';

export type QuestGate = 'ear' | 'spell' | 'boss';

export const QUEST_GATES: readonly QuestGate[] = ['ear', 'spell', 'boss'];

export interface GateMeta {
  label: string;
  emoji: string;
  hint: string;
  /** 满分（用于「32/40 分」这类展示） */
  max: number;
}

export const GATE_META: Record<QuestGate, GateMeta> = {
  ear: { label: '听辨', emoji: '👂', hint: '声韵母双胞胎', max: 40 },
  spell: { label: '拼词', emoji: '🧩', hint: '声母+韵母+声调', max: 40 },
  boss: { label: '擂台', emoji: '🔥', hint: '限时四选一', max: 100 },
};

/** 每扇门记哪几种模式：擂台也认整卷模拟（整卷里有擂台段）。 */
const GATE_MODES: Record<QuestGate, readonly RunMode[]> = {
  ear: ['ear'],
  spell: ['spell'],
  boss: ['boss', 'mock'],
};

/** 擂台要先听懂、再拼准（两扇门各 ≥1 星）才开门。 */
const GATE_PREREQ: Record<QuestGate, readonly QuestGate[]> = {
  ear: [],
  spell: [],
  boss: ['ear', 'spell'],
};

const LEVEL_TAGS = [
  'b—d / p—q，先分清送气',
  'm—n / f—h，前后鼻音入门',
  'z—zh / c—ch，平翘舌主战场',
  's—sh / j—q，ian—iang 拉长听',
  'n—l / g—k，ü 与 üe 收尾',
];

export interface GateState {
  gate: QuestGate;
  label: string;
  emoji: string;
  hint: string;
  max: number;
  /** 该门历史最好成绩对应的星星（0 = 还没过） */
  stars: 0 | 1 | 2 | 3;
  best: number;
  plays: number;
  unlocked: boolean;
  /** 锁着时的提示，解锁为 null */
  lockReason: string | null;
}

export interface QuestLevel {
  /** 0 起的关卡下标 */
  index: number;
  /** 1 起的关号（显示「第 N 关」） */
  no: number;
  paperId: string;
  title: string;
  tag: string;
  unlocked: boolean;
  /** 三扇门都 ≥1 星 */
  cleared: boolean;
  /** 三扇门星星之和，0—9 */
  stars: number;
  gates: GateState[];
  /** 这一关下一扇该开的门（已过关或锁着为 null） */
  nextGate: QuestGate | null;
}

export interface QuestBoard {
  levels: QuestLevel[];
  cleared: number;
  total: number;
  stars: number;
  maxStars: number;
  /** 下一个推荐动作：最早一扇「已解锁但还没星」的门 */
  nextGate: { levelIndex: number; no: number; paperId: string; gate: QuestGate } | null;
  finished: boolean;
}

interface GateBest {
  stars: 0 | 1 | 2 | 3;
  best: number;
  plays: number;
}

/** 某一卷某一扇门的历史最好成绩（星星取最好一次，分数取最高分）。 */
export function gateBest(progress: PqProgress, paperId: string, gate: QuestGate): GateBest {
  const modes = GATE_MODES[gate];
  let stars: 0 | 1 | 2 | 3 = 0;
  let best = 0;
  let plays = 0;
  for (const run of progress.runs) {
    if (run.paperId !== paperId) continue;
    if (!modes.includes(run.mode)) continue;
    plays += 1;
    if (run.score > best) best = run.score;
    const s = clampStars(run.stars);
    if (s > stars) stars = s;
  }
  return { stars, best, plays };
}

function clampStars(v: unknown): 0 | 1 | 2 | 3 {
  const n = Math.trunc(Number(v) || 0);
  if (n <= 0) return 0;
  if (n >= 3) return 3;
  return n as 1 | 2;
}

function gateState(
  progress: PqProgress,
  paperId: string,
  gate: QuestGate,
  sibs: GateState[]
): GateState {
  const meta = GATE_META[gate];
  const hit = gateBest(progress, paperId, gate);
  const missing = GATE_PREREQ[gate].filter((need) => {
    const sib = sibs.find((s) => s.gate === need);
    return !sib || sib.stars <= 0;
  });
  const unlocked = missing.length === 0;
  return {
    gate,
    label: meta.label,
    emoji: meta.emoji,
    hint: meta.hint,
    max: meta.max,
    stars: hit.stars,
    best: hit.best,
    plays: hit.plays,
    unlocked,
    lockReason: unlocked
      ? null
      : '先过「' + missing.map((g) => GATE_META[g].label).join('」「') + '」拿到一星',
  };
}

/** 按关卡顺序算整张闯关地图。 */
export function buildQuest(progress: PqProgress, papers: readonly Paper[] = PAPERS): QuestBoard {
  const levels: QuestLevel[] = [];
  let prevCleared = true;
  for (let i = 0; i < papers.length; i++) {
    const paper = papers[i];
    const gates: GateState[] = [];
    for (const gate of QUEST_GATES) gates.push(gateState(progress, paper.id, gate, gates));
    const stars = gates.reduce((sum, g) => sum + g.stars, 0);
    const cleared = gates.every((g) => g.stars > 0);
    const next = gates.find((g) => g.unlocked && g.stars === 0);
    levels.push({
      index: i,
      no: i + 1,
      paperId: paper.id,
      title: paper.title,
      tag: LEVEL_TAGS[i] ?? '听辨 · 拼词 · 擂台',
      unlocked: prevCleared,
      cleared,
      stars,
      gates,
      nextGate: cleared || !prevCleared ? null : (next?.gate ?? null),
    });
    prevCleared = cleared;
  }
  const clearedCount = levels.filter((l) => l.cleared).length;
  const stars = levels.reduce((sum, l) => sum + l.stars, 0);
  const rec = levels.find((l) => l.unlocked && !l.cleared && l.nextGate !== null);
  return {
    levels,
    cleared: clearedCount,
    total: levels.length,
    stars,
    maxStars: levels.length * QUEST_GATES.length * 3,
    nextGate:
      rec && rec.nextGate
        ? { levelIndex: rec.index, no: rec.no, paperId: rec.paperId, gate: rec.nextGate }
        : null,
    finished: clearedCount === levels.length && levels.length > 0,
  };
}

/** 闯关的总星数与「是否已解锁某关」，给首页以外的页面（如家长侧）复用。 */
export function questStars(progress: PqProgress): number {
  return buildQuest(progress).stars;
}
