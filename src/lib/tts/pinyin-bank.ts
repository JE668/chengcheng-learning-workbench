/**
 * 拼音单音节音素库（P0，2026-12-20）。
 *
 * 旧做法：把拼音交给「同音汉字」让中文 TTS 去念那个字——多音字、缺字的声调
 * （如 a 的三声没有代表字）、语气词（啊/哦）都会被读错。
 * 现在：speakPinyin 先查本表，直接播「音节+声调」对应的单音节音频
 * （public/audio/pinyin/{base}{tone}.mp3，由 scripts/gen-pinyin-audio.py 生成，
 *  并用基频轮廓自动验收过声调）；表里没有的组合才回退旧的借音汉字方案。
 */
import bank from './pinyin-bank.json';
import hanTable from './pinyin-han-reading.json';

const BANK_KEYS = new Set<string>((bank.keys as string).split(' ').filter(Boolean));
/** 内容版本（8 位 hex，生成器按全部 mp3 的摘要算出）：音频一变 URL 的 ?v= 就变，配合 immutable 缓存头。 */
const BANK_REV = (bank as { rev?: string }).rev || '';
const HAN_READING = hanTable as Record<string, string>;

/** 带调元音 → [无调字母, 声调]。ü/ǖǘǚǜ 统一记作 v（与 pypinyin 的 TONE3 键风格一致）。 */
const MARKS: Record<string, [string, number]> = {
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
  ǖ: ['v', 1],
  ǘ: ['v', 2],
  ǚ: ['v', 3],
  ǜ: ['v', 4],
};

export interface ParsedPinyin {
  /** 不带调音节，ü 记作 v（例：nǚ → nv） */
  base: string;
  /** 1-4；音节里没有声调标记时为 0 */
  tone: number;
}

/** 拆音节：去调号、ü→v，识别调号或末尾数字（ma3）里的声调。 */
export function parsePinyin(syllable: string): ParsedPinyin {
  const raw = String(syllable).trim().toLowerCase().replace(/u:/g, 'v');
  let tone = 0;
  let base = '';
  for (const ch of raw) {
    const m = MARKS[ch];
    if (m) {
      base += m[0];
      if (tone === 0) tone = m[1];
    } else if (ch === 'ü') {
      base += 'v';
    } else if (ch >= '1' && ch <= '4') {
      if (tone === 0) tone = Number(ch);
    } else if (ch === '0' || ch === '5') {
      // 轻声 / 无调数字（pypinyin 的 a5）：忽略，不算进音节
    } else if (ch !== "'" && ch !== ' ') {
      base += ch;
    }
  }
  return { base, tone };
}

export function hasPinyinClip(key: string): boolean {
  return BANK_KEYS.has(key);
}

/** 音素库清单（测试 / 校验脚本用）。 */
export function pinyinBankKeys(): string[] {
  return Array.from(BANK_KEYS);
}

export function pinyinBankRev(): string {
  return BANK_REV;
}

export function pinyinClipUrl(key: string): string {
  return '/audio/pinyin/' + key + '.mp3' + (BANK_REV ? '?v=' + BANK_REV : '');
}

/** 查一个汉字的默认读音（音节+声调），供 tone=0 的旧调用点推断声调。 */
export function hanReading(han: string): ParsedPinyin | null {
  const r = HAN_READING[han];
  if (!r) return null;
  return parsePinyin(r);
}

/**
 * 解析该念哪一条音素：
 *   1. 显式 tone（1-4）+ 无调音节（PinyinSpell：q.target + q.t+1）；
 *   2. 音节自带调号（pinyin-quest：bái → bai2）；
 *   3. 都没有时，用借音汉字的字典读音推声调（pinyin-blend：ba + 八 → ba1）；
 *   4. 表中没有 → null（调用方回退旧的 playTts 借字方案）。
 */
export function resolvePinyinClip(syllable: string, tone = 0, han?: string): string | null {
  const parsed = parsePinyin(syllable);
  const t = tone >= 1 && tone <= 4 ? tone : parsed.tone;
  if (t >= 1 && t <= 4) {
    const key = parsed.base + String(t);
    if (BANK_KEYS.has(key)) return key;
  }
  if (han) {
    const ch = Array.from(han).find((c) => /[\u4e00-\u9fff]/.test(c));
    if (ch) {
      const r = HAN_READING[ch];
      if (r) {
        if (BANK_KEYS.has(r)) return r;
        // 轻声（啊 a5 / 呢 ne5）没有独立音素条目，卡片朗读按一声处理（啊 → ā）
        const rt = parsePinyin(r);
        if (rt.tone === 0 && BANK_KEYS.has(rt.base + '1')) return rt.base + '1';
      }
    }
  }
  return null;
}
