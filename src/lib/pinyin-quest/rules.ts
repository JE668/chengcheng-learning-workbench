/**
 * 🎲 拼音闯关规则层（纯函数，无 React、无 DOM、无 Math.random）。
 *
 * 沿用 GA（Game-Anything）的三条约定：
 *  1. 确定性——所有随机走 mulberry32（ga-engine.makeRng），同一 seed 复现同一局；
 *  2. 规则与视图分离——出题、判分、折算全在这里，组件只渲染；
 *  3. 每个选择立即影响结果——judge* 返回 { ok, why }，视图据此播反馈。
 */
import { makeRng } from '@/lib/ga-engine';
import type { Paper, PairRound, Probe, SyllableRef, WordSyllable } from './data';

export type Rng = ReturnType<typeof makeRng>;

// ---------------------------------------------------------------------------
// 种子
// ---------------------------------------------------------------------------

/** FNV-1a：把任意字符串（日期、卷号）压成 32 位种子。 */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 一局的种子：同一卷、同一扇门、同一轮（attempt）永远抽到同一套题。
 *
 * GA 口径：种子由「这一局」决定而不是由日期决定 —— 想看同一局就带上 ?seed=。
 */
export function runSeed(paperId: string, gate: string, attempt: number): number {
  return hashString(paperId + ':' + gate + ':' + Math.trunc(attempt));
}

// ---------------------------------------------------------------------------
// 音节拆解（声母 / 韵母 / 声调）
// ---------------------------------------------------------------------------

export type Tone = 0 | 1 | 2 | 3 | 4;

/** 带调字符 → [无调字母, 声调]。 */
const TONE_OF: Record<string, [string, Tone]> = {
  ā: ['a', 1],
  á: ['a', 2],
  ǎ: ['a', 3],
  à: ['a', 4],
  ē: ['e', 1],
  é: ['e', 2],
  ě: ['e', 3],
  è: ['e', 4],
  ī: ['i', 1],
  í: ['i', 2],
  ǐ: ['i', 3],
  ì: ['i', 4],
  ō: ['o', 1],
  ó: ['o', 2],
  ǒ: ['o', 3],
  ò: ['o', 4],
  ū: ['u', 1],
  ú: ['u', 2],
  ǔ: ['u', 3],
  ù: ['u', 4],
  ǖ: ['ü', 1],
  ǘ: ['ü', 2],
  ǚ: ['ü', 3],
  ǜ: ['ü', 4],
};

/** 声母表：长的优先，zh/ch/sh 必须先于 z/c/s 匹配。 */
const INITIALS = [
  'zh',
  'ch',
  'sh',
  'b',
  'p',
  'm',
  'f',
  'd',
  't',
  'n',
  'l',
  'g',
  'k',
  'h',
  'j',
  'q',
  'x',
  'r',
  'z',
  'c',
  's',
  'y',
  'w',
];

export interface SyllableParts {
  /** 声母（零声母音节为空串） */
  initial: string;
  /** 韵母（ü 采用带两点写法，方便孩子区分 u/ü） */
  final: string;
  tone: Tone;
}

/** 去调 + 取声调。 */
export function stripTone(py: string): { base: string; tone: Tone } {
  let base = '';
  let tone: Tone = 0;
  for (const ch of py.trim().toLowerCase()) {
    const hit = TONE_OF[ch];
    if (hit) {
      base += hit[0];
      tone = hit[1];
    } else {
      base += ch;
    }
  }
  return { base, tone };
}

/**
 * 把拼音音节拆成声母/韵母/声调。
 *
 * 关键规则（一年级考点）：j/q/x/y 后的 u 实际是 ü —— ju 是「菊」不是「朱」，
 * 所以 yun 的韵母要还原成 ün，jue 是 üe。er 视为零声母整体韵母。
 */
export function parseSyllable(py: string): SyllableParts {
  const { base, tone } = stripTone(py);
  if (!base) return { initial: '', final: '', tone: 0 };
  if (base === 'er') return { initial: '', final: 'er', tone };
  if (base === 'ê' || base === 'e^') return { initial: '', final: 'ê', tone };
  const initial = INITIALS.find((i) => base.startsWith(i)) ?? '';
  let final = base.slice(initial.length);
  if (!final) return { initial, final: initial, tone };
  if (initial === 'j' || initial === 'q' || initial === 'x' || initial === 'y') {
    if (final === 'u') final = 'ü';
    else if (final === 'un') final = 'ün';
    else if (final === 'ue') final = 'üe';
    else if (final === 'uan') final = 'üan';
  }
  return { initial, final, tone };
}

/** 声调符号（ˉˊˇˋ 与轻声）。 */
export const TONE_SYMBOLS = ['', 'ˉ', 'ˊ', 'ˇ', 'ˋ'];
export const TONE_NAMES = ['轻声', '一声', '二声', '三声', '四声'];

// ---------------------------------------------------------------------------
// 听辨：最小对立对
// ---------------------------------------------------------------------------

export interface EarQuestion {
  /** 所属对立对，用于错音统计（如 b-d、an-ang） */
  key: string;
  kind: PairRound['kind'];
  /** 要播的那个音（卡面标签） */
  answer: string;
  /** 两张卡（顺序已按种子打乱） */
  cards: string[];
  /** 借汉字发声 */
  han: string;
  py: string;
}

/** 一组对立对出 count 题：两侧例题打乱后取前 count 个。 */
export function buildPairQuestions(pair: PairRound, rng: Rng, count = 4): EarQuestion[] {
  const pool: { probe: Probe; answer: string }[] = [];
  for (const probe of pair.aProbes) pool.push({ probe, answer: pair.a });
  for (const probe of pair.bProbes) pool.push({ probe, answer: pair.b });
  return rng
    .shuffle(pool)
    .slice(0, Math.min(count, pool.length))
    .map(({ probe, answer }) => ({
      key: pair.key,
      kind: pair.kind,
      answer,
      cards: rng.shuffle([pair.a, pair.b]),
      han: probe.han,
      py: probe.py,
    }));
}

/** 整卷听辨：所有对立对各取若干题，最后整体再打乱。 */
export function buildEarQuestions(paper: Paper, rng: Rng, perPair = 4): EarQuestion[] {
  const all = [...paper.initials, ...paper.finals].flatMap((pair) =>
    buildPairQuestions(pair, rng, perPair)
  );
  return rng.shuffle(all);
}

// ---------------------------------------------------------------------------
// 拼词：声母 + 韵母 + 声调
// ---------------------------------------------------------------------------

/** 容易混的声母对，拼装台的干扰项从这里取，避免「随便三个字母」。 */
const CONFUSABLE_INITIALS: Record<string, string[]> = {
  b: ['d', 'p'],
  d: ['b', 't'],
  p: ['b', 'q'],
  q: ['p', 'j'],
  m: ['n', 'f'],
  n: ['m', 'l'],
  f: ['h', 'm'],
  h: ['f', 'k'],
  z: ['zh', 'c'],
  zh: ['z', 'ch'],
  c: ['ch', 'z'],
  ch: ['c', 'zh'],
  s: ['sh', 'x'],
  sh: ['s', 'zh'],
  j: ['q', 'x'],
  x: ['j', 's'],
  g: ['k', 'h'],
  k: ['g', 'h'],
  l: ['n', 'r'],
  r: ['l', 'y'],
  t: ['d', 'n'],
  y: ['w', 'r'],
  w: ['y', 'h'],
};

/** 容易混的韵母对。 */
const CONFUSABLE_FINALS: Record<string, string[]> = {
  a: ['o', 'ai'],
  o: ['a', 'ou'],
  e: ['er', 'ei'],
  er: ['e', 'ei'],
  i: ['u', 'ie'],
  u: ['ü', 'ou'],
  ü: ['u', 'üe'],
  ai: ['ei', 'a'],
  ei: ['ai', 'ie'],
  ao: ['ou', 'ai'],
  ou: ['ao', 'o'],
  an: ['ang', 'en'],
  ang: ['an', 'eng'],
  en: ['eng', 'an'],
  eng: ['en', 'ong'],
  ong: ['eng', 'ang'],
  in: ['ing', 'ian'],
  ing: ['in', 'iang'],
  ie: ['üe', 'ei'],
  üe: ['ie', 'ü'],
  ui: ['iu', 'ei'],
  iu: ['ui', 'ou'],
  un: ['ün', 'ong'],
  ün: ['un', 'in'],
  ian: ['iang', 'in'],
  iang: ['ian', 'ing'],
};

const INITIAL_FALLBACK = ['b', 'd', 'p', 'n', 'l', 'zh', 'z'];
const FINAL_FALLBACK = ['a', 'i', 'u', 'ai', 'an', 'ang', 'ing'];

/** 以 answer 开头、再补干扰项，凑满 3 个不重复选项。 */
function optionsWith(
  answer: string,
  distractors: string[] | undefined,
  fallback: string[]
): string[] {
  const out = [answer];
  for (const d of [...(distractors ?? []), ...fallback]) {
    if (out.length >= 3) break;
    if (!out.includes(d)) out.push(d);
  }
  return out;
}

export interface SpellQuestion {
  han: string;
  emoji?: string;
  /** 要拼的那个音节（整词里按种子挑一个） */
  syllable: WordSyllable;
  answer: SyllableParts;
  /** 三个选择盘的选项（都含正确答案） */
  initialOptions: string[];
  finalOptions: string[];
}

/** 整卷拼词：每个词挑一个音节，按种子决定问哪个。 */
export function buildSpellQuestions(paper: Paper, rng: Rng): SpellQuestion[] {
  return paper.words.map((word) => {
    // 只挑「有声母」的音节：零声母（耳 ěr、鹅 é）在拼装台上没有声母盘可选
    const candidates = word.syllables.filter((s) => parseSyllable(s.py).initial !== '');
    const pool = candidates.length > 0 ? candidates : word.syllables;
    const syllable = pool[rng.int(0, pool.length - 1)];
    const answer = parseSyllable(syllable.py);
    return {
      han: word.han,
      emoji: word.emoji,
      syllable,
      answer,
      initialOptions: rng.shuffle(
        optionsWith(answer.initial, CONFUSABLE_INITIALS[answer.initial], INITIAL_FALLBACK)
      ),
      finalOptions: rng.shuffle(
        optionsWith(answer.final, CONFUSABLE_FINALS_MAP[answer.final], FINAL_FALLBACK)
      ),
    };
  });
}

const CONFUSABLE_FINALS_MAP = CONFUSABLE_FINALS;

export interface SpellPick {
  initial: string;
  final: string;
  tone: Tone;
}

/** 判一次拼装：三盘全对才算对，否则指出错在哪一盘。 */
export function judgeSpell(
  pick: SpellPick,
  answer: SyllableParts
): { ok: boolean; wrong: ('initial' | 'final' | 'tone')[] } {
  const wrong: ('initial' | 'final' | 'tone')[] = [];
  if (pick.initial !== answer.initial) wrong.push('initial');
  if (pick.final !== answer.final) wrong.push('final');
  if (pick.tone !== answer.tone) wrong.push('tone');
  return { ok: wrong.length === 0, wrong };
}

// ---------------------------------------------------------------------------
// BOSS 擂台：听音选音节（四选一）
// ---------------------------------------------------------------------------

export interface BossOption {
  py: string;
  han: string;
}

export interface BossQuestion {
  answer: BossOption;
  options: BossOption[];
}

/** 从全部音节里抽 count 题，干扰项优先同韵母/同声母/同调异调，逼孩子真听清。 */
export function buildBossQuestions(pool: SyllableRef[], rng: Rng, count = 12): BossQuestion[] {
  const base = rng.shuffle(pool);
  const questions: BossQuestion[] = [];
  for (const item of base) {
    if (questions.length >= count) break;
    const answer = { py: item.py, han: item.han };
    const parts = parseSyllable(item.py);
    const distractors = pool.filter((s) => {
      if (s.py === item.py) return false;
      const p = parseSyllable(s.py);
      return (
        p.final === parts.final ||
        p.initial === parts.initial ||
        stripTone(s.py).base === stripTone(item.py).base
      );
    });
    const options: BossOption[] = [answer];
    for (const d of rng.shuffle(distractors)) {
      if (options.length >= 4) break;
      if (!options.some((o) => o.py === d.py)) options.push({ py: d.py, han: d.han });
    }
    for (const d of rng.shuffle(pool)) {
      if (options.length >= 4) break;
      if (!options.some((o) => o.py === d.py)) options.push({ py: d.py, han: d.han });
    }
    questions.push({ answer, options: rng.shuffle(options) });
  }
  return questions;
}

// ---------------------------------------------------------------------------
// 计分与星级（与练习卷 40 / 40 / 20 同口径）
// ---------------------------------------------------------------------------

export const SECTION_POINTS = { ear: 40, spell: 40, sentence: 20 } as const;

export interface SectionScores {
  ear: number;
  spell: number;
  sentence: number;
}

/** 把「答对几题」折成卷面分：四舍五入到整数，且不超过该段满分。 */
export function sectionScore(correct: number, total: number, max: number): number {
  if (total <= 0) return 0;
  const clamped = Math.max(0, Math.min(total, correct));
  return Math.round((clamped / total) * max);
}

/** 0~100 → 星级：90 三星 / 75 二星 / 60 一星。 */
export function starsFor(score: number): 0 | 1 | 2 | 3 {
  if (score >= 90) return 3;
  if (score >= 75) return 2;
  if (score >= 60) return 1;
  return 0;
}

export function totalScore(s: SectionScores): number {
  return Math.max(0, Math.min(100, Math.round(s.ear + s.spell + s.sentence)));
}

// ---------------------------------------------------------------------------
// 语音识别结果比对
// ---------------------------------------------------------------------------

/** 只留汉字/字母/数字：ASR 会返回标点、空格、繁简差异，先抹平。 */
export function normalizeSpeech(text: string): string {
  return text.replace(/[\s，。！？、；：,.!?;:'"“”‘’（）()《》【】\-—…·]/g, '').toLowerCase();
}

/** 最长公共子序列长度（字符级），用来容忍 ASR 的个别错字。 */
export function lcsLength(a: string, b: string): number {
  if (!a || !b) return 0;
  const prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : Math.max(prev[j], prev[j - 1]);
      diag = tmp;
    }
  }
  return prev[b.length];
}

export interface SpokenMatch {
  ok: boolean;
  /** 命中比例 0~1 */
  ratio: number;
}

/**
 * 判「读得对不对」。
 *
 * ratio = LCS / 目标字数。词要求 100%（两个字错一个就是错词），
 * 句子放宽到 0.8（11 字句子容忍 2 个 ASR 误识别，孩子不会因为机器听错被扣分）。
 */
export function matchSpoken(
  spoken: string,
  target: string,
  kind: 'word' | 'sentence'
): SpokenMatch {
  const a = normalizeSpeech(spoken).replace(/[^\u4e00-\u9fffa-z0-9]/g, '');
  const b = normalizeSpeech(target).replace(/[^\u4e00-\u9fffa-z0-9]/g, '');
  if (!a || !b) return { ok: false, ratio: 0 };
  const ratio = lcsLength(a, b) / b.length;
  const threshold = kind === 'word' ? 1 : 0.8;
  return { ok: ratio >= threshold - 1e-9, ratio };
}

/** 朗读提示：把「识别到 X」写成孩子看得懂的一句话。 */
export function spokenHint(spoken: string, target: string): string {
  const got = normalizeSpeech(spoken);
  if (!got) return '没有听到声音，靠近一点再读一次吧～';
  return '听到的是「' + got + '」，再读一次「' + target + '」试试～';
}

// ---------------------------------------------------------------------------
// 阶段回报（三个关卡统一口径：只报「答对几题」，分数由上层折算）
// ---------------------------------------------------------------------------

export interface MistakeHit {
  /** 对立对 key */
  pair: string;
  /** 孩子选/听到的卡面 */
  shown: string;
  /** 正确卡面 */
  answer: string;
}

export interface StageReport {
  correct: number;
  total: number;
  mistakes: MistakeHit[];
}
/** 一关的成绩：分数、星级、题量与错音（上层直接落库/展示）。 */
export interface StageScore {
  score: number;
  stars: 0 | 1 | 2 | 3;
  correct: number;
  total: number;
  mistakes: MistakeHit[];
}

/** 把「答对几题」折算成某一段的卷面分与星级（percentage 换星）。 */
export function scoreStage(report: StageReport, max: number): StageScore {
  const score = sectionScore(report.correct, report.total, max);
  const percentage = report.total > 0 ? (report.correct / report.total) * 100 : 0;
  return {
    score,
    stars: starsFor(percentage),
    correct: report.correct,
    total: report.total,
    mistakes: report.mistakes,
  };
}
