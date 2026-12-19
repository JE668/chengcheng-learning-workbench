import type { PracticeQuestion } from '@/lib/daily-practice';

/** 每日一练的五种「机关」：每一种都要孩子动手，机关产出选项下标再交给状态机。 */
export type MachineKind = 'dial' | 'scale' | 'tone' | 'spell' | 'grab';

const TONE_MARKS: Record<string, number> = {
  ā: 1,
  ē: 1,
  ī: 1,
  ō: 1,
  ū: 1,
  ǖ: 1,
  á: 2,
  é: 2,
  í: 2,
  ó: 2,
  ú: 2,
  ǘ: 2,
  ǎ: 3,
  ě: 3,
  ǐ: 3,
  ǒ: 3,
  ǔ: 3,
  ǚ: 3,
  à: 4,
  è: 4,
  ì: 4,
  ò: 4,
  ù: 4,
  ǜ: 4,
};

/** 从带调拼音里读出它是第几声；读不出返回 0。 */
export function toneOf(pinyin: string): number {
  for (const ch of pinyin) {
    const tone = TONE_MARKS[ch];
    if (tone) return tone;
  }
  return 0;
}

export const TONE_NAMES = ['一声', '二声', '三声', '四声'];

/** 按题型选机关。判断只看题目数据，不依赖随机，保证首帧稳定。 */
export function machineFor(question: PracticeQuestion): MachineKind {
  if (question.kind === 'math') {
    if (question.options.every((option) => /^\d+$/.test(option))) return 'dial';
    if (question.options.every((option) => option === '>' || option === '<' || option === '='))
      return 'scale';
    return 'grab';
  }
  if (question.kind === 'pinyin') {
    const tones = question.options.map(toneOf);
    const allToneless = tones.every((tone) => tone > 0);
    if (question.options.length === 4 && allToneless && new Set(tones).size === 4) return 'tone';
    return 'grab';
  }
  if (
    question.kind === 'english' &&
    question.subtype !== 'initial' &&
    /^[a-z]{3,9}$/.test(question.word) &&
    question.options.includes(question.word)
  )
    return 'spell';
  return 'grab';
}

/** 每个机关的操作提示，直接显示给孩子。 */
export function machineHint(kind: MachineKind): string {
  switch (kind) {
    case 'dial':
      return '算一算，把指针拨到答案上，再按「确认拨号」';
    case 'scale':
      return '看看两边哪个重，把 > < = 砝码拖到秤梁上';
    case 'tone':
      return '听一听，把音符送到对应的声调轨道，再按「播放」';
    case 'spell':
      return '按顺序点字母积木，拼出这个词';
    default:
      return '抓住举着正确答案牌子的萌可';
  }
}

/** 字符串散列（FNV-1a），用来给同一道题固定的字母架顺序。 */
export function seedOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** 确定性洗牌：同 seed 同结果，避免首帧随机导致水合不一致。 */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = items.slice();
  let state = seed || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

const SPARE_LETTERS = ['e', 'o', 'a', 't', 'n', 's', 'r', 'l'];

/** 字母积木架：正确单词的字母 + 2 块干扰字母，顺序由题目 id 决定。 */
export function spellBlocks(word: string, seed: number): string[] {
  const letters = word.toLowerCase().split('');
  const extras = SPARE_LETTERS.filter((letter) => !letters.includes(letter)).slice(0, 2);
  return shuffled([...letters, ...extras], seed);
}

/** 拼出的词不对时，交给状态机哪个选项下标：能对上某个错误选项就用它，否则挑第一个不是答案的。 */
export function wrongIndexOf(question: PracticeQuestion, spelled: string): number {
  const hit = question.options.findIndex(
    (option, index) => index !== question.answer && option.toLowerCase() === spelled
  );
  if (hit >= 0) return hit;
  const fallback = question.options.findIndex((_, index) => index !== question.answer);
  return fallback >= 0 ? fallback : question.answer;
}

/** 机关图标与名字：结算页的复盘、熟练度都靠这两张表，保证全站叫法一致。 */
export const MACHINE_ICON: Record<MachineKind, string> = {
  dial: '🎛️',
  scale: '⚖️',
  tone: '🎵',
  spell: '🧱',
  grab: '🐰',
};

export const MACHINE_NAME: Record<MachineKind, string> = {
  dial: '拨号盘',
  scale: '天平砝码',
  tone: '声调轨道',
  spell: '字母积木',
  grab: '抓萌可',
};

export const MACHINE_ORDER: MachineKind[] = ['dial', 'scale', 'tone', 'spell', 'grab'];

/** 结算复盘的一行：这道题用了哪个机关、点了几次、第一次是否就答对、花了多久。 */
export interface MachineReview {
  kind: MachineKind;
  label: string;
  tries: number;
  firstOk: boolean;
  ms: number;
}

/** 复盘用的短标签：题干压到一行，长题截断加省略号。 */
export function reviewLabel(question: PracticeQuestion): string {
  const text = question.prompt.replace(/\s+/g, ' ').trim();
  return text.length > 14 ? text.slice(0, 13) + '…' : text;
}

/** 把一局的复盘行按机关归并：哪种机关用得多、哪种一次就过。 */
export function machineStats(reviews: readonly MachineReview[]) {
  const stats: { kind: MachineKind; total: number; firstOk: number; avgTries: number }[] = [];
  for (const kind of MACHINE_ORDER) {
    const rows = reviews.filter((row) => row.kind === kind);
    if (rows.length === 0) continue;
    const firstOk = rows.filter((row) => row.firstOk).length;
    const tries = rows.reduce((sum, row) => sum + Math.max(1, row.tries), 0);
    stats.push({ kind, total: rows.length, firstOk, avgTries: tries / rows.length });
  }
  return stats;
}

export const TONE_CURVES = [
  'M6 20 L74 20',
  'M6 30 L74 8',
  'M6 22 C 22 44, 40 -2, 74 26',
  'M6 8 L74 30',
];
