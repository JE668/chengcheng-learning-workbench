'use client';

/**
 * 一局复盘（recap）：把「分数」翻译成「这局哪里可以改」。
 *
 * 为什么单独一个纯函数模块：47 个游戏共用 useGaRun，留痕（answers）已经记了
 * 每题的对错/用时/连击，但结算页只显示分数和最近五次——孩子看到的是数字，
 * 看不到「第 7 题卡了 9 秒」「连击在第 9 题断了」「进位这类错了 3 次」。
 * 把这三件事算出来，刷分才有机会变成学会。
 *
 * 全部是纯函数（除了两个 localStorage 读写），因此 SSR 与客户端同口径，
 * 也方便单测——文案规则不依赖 DOM。
 */

export interface RecapAnswer {
  /** 题目编号（1 起） */
  q: number;
  ok: boolean;
  /** 该题用时（毫秒） */
  ms: number;
  /** 答完这题后的连击 */
  streak: number;
  /** 题型标签（可选）：进位 / 声调 / 反义词… 没有就按整局统计 */
  tag?: string;
}

export interface Recap {
  total: number;
  correct: number;
  avgMs: number;
  /** 给结算页的 1-3 句话（已按重要度排序） */
  lines: string[];
  /** 最慢的一题 */
  slowest: { q: number; ms: number } | null;
  /** 连击断在哪一题 */
  breakAt: number | null;
  /** 错得最多的题型 */
  weakTag: string | null;
}

const RECAP_KEY_PREFIX = 'cc:gaRecap:v1:';

function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

/**
 * 一局复盘。规则（按重要度）：
 *  1. 全对 → 只夸 + （如果慢）提一句速度；
 *  2. 错得最多的题型（错 ≥2 次）→ 下局先过这一类；
 *  3. 最慢一题（比平均慢 50% 且 ≥2.5 秒）→ 建议先跳过再回头；
 *  4. 连击断点（断之前连了 ≥3）→ 提醒「稳住比连击重要」；
 *  5. 正确率不到一半 → 建议回上一档。
 * 最多 3 行，避免结算页变成一张试卷分析。
 */
export function buildRecap(answers: RecapAnswer[]): Recap {
  const total = answers.length;
  const correct = answers.filter((a) => a.ok).length;
  const avgMs = total ? Math.round(answers.reduce((s, a) => s + a.ms, 0) / total) : 0;
  const empty: Recap = {
    total,
    correct,
    avgMs,
    lines: [],
    slowest: null,
    breakAt: null,
    weakTag: null,
  };
  if (!total) return empty;

  // 最慢的一题（并列取靠前的，保证确定性）
  let slowest: { q: number; ms: number } | null = null;
  for (const a of answers) {
    if (!slowest || a.ms > slowest.ms) slowest = { q: a.q, ms: a.ms };
  }

  // 连击断点：第一个错，且断之前已经连了 3 个以上
  let breakAt: number | null = null;
  let brokenStreak = 0;
  for (let i = 0; i < answers.length; i++) {
    if (!answers[i].ok) {
      const before = answers[i - 1]?.streak ?? 0;
      if (before >= 3) {
        breakAt = answers[i].q;
        brokenStreak = before;
      }
      break;
    }
  }

  // 错得最多的题型（只有带 tag 的作答参与）
  const wrongByTag = new Map<string, number>();
  for (const a of answers) {
    if (a.ok || !a.tag) continue;
    wrongByTag.set(a.tag, (wrongByTag.get(a.tag) ?? 0) + 1);
  }
  let weakTag: string | null = null;
  let weakCount = 0;
  for (const [tag, n] of [...wrongByTag.entries()].sort(
    (x, y) => y[1] - x[1] || x[0].localeCompare(y[0])
  )) {
    if (n >= 2) {
      weakTag = tag;
      weakCount = n;
    }
    break;
  }

  const lines: string[] = [];
  if (correct === total) {
    lines.push('🌟 全对！下一局可以试更难的一档。');
    if (avgMs >= 6000) lines.push('不过平均每题 ' + seconds(avgMs) + ' 秒，想清楚再动手会更快。');
    return { ...empty, lines, slowest, breakAt, weakTag };
  }

  lines.push('对了 ' + correct + '/' + total + '，平均每题 ' + seconds(avgMs) + ' 秒。');
  const hints: string[] = [];
  if (weakTag) {
    hints.push('「' + weakTag + '」错了 ' + weakCount + ' 次，下局先把这一类过一遍。');
  }
  if (slowest && slowest.ms >= Math.max(2500, avgMs * 1.5)) {
    hints.push(
      '第 ' + slowest.q + ' 题卡了 ' + seconds(slowest.ms) + ' 秒，先跳过它、回头再想会更快。'
    );
  }
  if (breakAt !== null) {
    hints.push('连击 x' + brokenStreak + ' 在第 ' + breakAt + ' 题断了；稳住比连击重要。');
  }
  if (correct * 2 < total) {
    hints.push('这一档有点难，回上一档多练两局再来。');
  }
  return { ...empty, lines: [...lines, ...hints].slice(0, 3), slowest, breakAt, weakTag };
}

/** 一行摘要（结算页顶部/日志用）。 */
export function recapSummary(recap: Recap): string {
  return recap.lines.join(' ');
}

/** 存本局复盘（结算页读；覆盖上一局）。存储不可用时静默。 */
export function saveRecap(gameId: string, recap: Recap): void {
  if (typeof window === 'undefined' || !recap.lines.length) return;
  try {
    localStorage.setItem(RECAP_KEY_PREFIX + gameId, JSON.stringify({ ...recap, at: Date.now() }));
  } catch {
    /* 存储不可用静默 */
  }
}

/** 读最近一局的复盘；没有/损坏返回 null。 */
export function loadRecap(gameId: string): Recap | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(RECAP_KEY_PREFIX + gameId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Recap>;
    if (!Array.isArray(parsed.lines) || !parsed.lines.length) return null;
    return {
      total: Number(parsed.total) || 0,
      correct: Number(parsed.correct) || 0,
      avgMs: Number(parsed.avgMs) || 0,
      lines: parsed.lines.filter((l): l is string => typeof l === 'string'),
      slowest: parsed.slowest ?? null,
      breakAt: typeof parsed.breakAt === 'number' ? parsed.breakAt : null,
      weakTag: typeof parsed.weakTag === 'string' ? parsed.weakTag : null,
    };
  } catch {
    return null;
  }
}

/** 批量读出每个游戏最近一局的薄弱题型（没有就跳过）。成长册用。 */
export function loadWeakTags(ids: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const tag = loadRecap(id)?.weakTag;
    if (tag) out[id] = tag;
  }
  return out;
}
