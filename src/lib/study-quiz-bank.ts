/**
 * 学习模块闯关的服务端题库（纯函数 + 种子可复现）。
 *
 * 从这里开始：同一个 (moduleKey, variant, seed) 永远产出同一套题、同一个选项顺序。
 * 答案只存在服务端题库与本轮快照里，客户端只拿到 PublicQuizQuestion（无 answer）。
 */
import { makeRng } from './ga-engine';
import {
  normalizeQuizVariant,
  resolveQuizRoundSize,
  SERVER_QUIZ_MODULES,
  starsForRound,
  type BankQuizQuestion,
  type PublicQuizQuestion,
} from './study-quiz-meta';
import { PROVERBS, ANTONYMS, QUANTIFIERS, RIDDLES } from './study-data/chinese-fun';
import { WORD_FORM } from './study-data/yiketie';
import { GRADE1_CHAR_UNITS } from './study-data/units';
import { CVC_WORDS, EN_SENTENCES } from './study-data/english';
import {
  WORD_PROBLEMS,
  ORDINALS,
  CLOCK_HALF,
  COMPARE_MORE,
  WEEK_CALENDAR,
} from './study-data/math';
import { READING_PASSAGES } from './study-data/texts';
import { POEM_PICTURE_Q, POEMS } from './study-data/poems';
import { PINYIN_BLEND } from './study-data/pinyin';
import { LISTEN_PICS, INITIAL_GROUPS } from './study-data/english-listen';

export { starsForRound };
export type { BankQuizQuestion, PublicQuizQuestion, QuizPromptSpec } from './study-quiz-meta';

type Rng = ReturnType<typeof makeRng>;

const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function productWord(p: number): string {
  if (p < 10) return CN[p];
  if (p === 10) return '一十';
  const tens = Math.floor(p / 10);
  const ones = p % 10;
  const t = tens === 1 ? '' : CN[tens];
  return ones === 0 ? t + '十' : t + '十' + CN[ones];
}

export function juci(a: number, b: number): string {
  const [x, y] = a <= b ? [a, b] : [b, a];
  const p = a * b;
  return CN[x] + CN[y] + (p < 10 ? '得' + CN[p] : productWord(p));
}

const JIUJIU_POOL: string[] = [];
for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) JIUJIU_POOL.push(juci(a, b));

function buildWordForm(rng: Rng): BankQuizQuestion[] {
  const out: BankQuizQuestion[] = [];
  for (const it of WORD_FORM) {
    out.push({
      prompt: { t: 'wordForm', char: it.char },
      speak: '给' + it.char + '组一个词，下面哪个对',
      options: rng.shuffle([it.word, ...it.wrongWords]),
      answer: it.word,
      kind: '组词',
    });
    out.push({
      prompt: { t: 'text', text: '用「' + it.word + '」说一句话，哪句说得通？' },
      speak: '用' + it.word + '说一句话，哪句说得通',
      options: rng.shuffle([it.sentenceOk, ...it.sentenceWrong]),
      answer: it.sentenceOk,
      kind: '造句',
    });
  }
  // 按课本单元出题（原 buildUnitWordItems 用 Math.random 选干扰项，这里用种子 RNG 复现同构题面）
  const allWords = Array.from(new Set(GRADE1_CHAR_UNITS.flatMap((u) => u.words)));
  const seen = new Set<string>();
  for (const u of GRADE1_CHAR_UNITS) {
    const unitChars = new Set(u.chars);
    for (const word of u.words) {
      const char = word.split('').find((c) => unitChars.has(c));
      if (!char) continue;
      const key = char + '|' + word;
      if (seen.has(key)) continue;
      seen.add(key);
      const wrongWords = rng
        .shuffle(allWords.filter((w) => w !== word && !w.includes(char)))
        .slice(0, 3);
      if (wrongWords.length < 3) continue;
      out.push({
        prompt: { t: 'wordForm', char, chapter: u.chapter, unit: u.unit },
        speak: '给' + char + '组一个词，下面哪个对',
        options: rng.shuffle([word, ...wrongWords]),
        answer: word,
        kind: '组词',
        chapter: u.unit,
      });
    }
  }
  return out;
}

function buildPinyinBlend(rng: Rng): BankQuizQuestion[] {
  return PINYIN_BLEND.map((x) => {
    const distract = rng
      .shuffle(PINYIN_BLEND.filter((y) => y.syllable !== x.syllable))
      .slice(0, 3)
      .map((y) => y.syllable);
    return {
      prompt: { t: 'pinyinBlend', sheng: x.sheng, yun: x.yun },
      speak: x.sheng + '和' + x.yun + '拼成什么音节',
      options: rng.shuffle([x.syllable, ...distract]),
      answer: x.syllable,
      kind: '拼音拼读',
    };
  });
}

function buildReading(rng: Rng): BankQuizQuestion[] {
  return READING_PASSAGES.map((p) => ({
    prompt: { t: 'reading', passage: p.passage, emoji: p.emoji, question: p.question },
    speak: p.question,
    options: rng.shuffle(p.options),
    answer: p.answer,
    kind: '阅读理解',
    chapter: p.chapter,
  }));
}

function buildAntonyms(rng: Rng): BankQuizQuestion[] {
  return ANTONYMS.map((x) => {
    const distract = rng.shuffle(ANTONYMS.filter((y) => y.b !== x.b).map((y) => y.b)).slice(0, 3);
    return {
      prompt: { t: 'antonym', emojiA: x.emojiA, a: x.a },
      speak: x.a + '的反义词是？',
      options: rng.shuffle([...distract, x.b]),
      answer: x.b,
      kind: '反义词',
    };
  });
}

function buildProverbs(rng: Rng): BankQuizQuestion[] {
  return PROVERBS.map((p) => {
    const distract = rng
      .shuffle(PROVERBS.filter((x) => x.second !== p.second).map((x) => x.second))
      .slice(0, 2);
    return {
      prompt: { t: 'proverb', first: p.first, hint: p.hint },
      speak: p.first + '，后半句是？',
      options: rng.shuffle([...distract, p.second]),
      answer: p.second,
      kind: '谚语',
    };
  });
}

function buildQuantifiers(rng: Rng): BankQuizQuestion[] {
  return QUANTIFIERS.map((q) => ({
    prompt: { t: 'quantifier', emoji: q.emoji, item: q.item },
    speak: '一什么' + q.item + '？',
    options: rng.shuffle(q.options),
    answer: q.correct,
    kind: '量词',
  }));
}

function buildRiddles(rng: Rng): BankQuizQuestion[] {
  return RIDDLES.map((r) => ({
    prompt: { t: 'riddle', riddle: r.riddle, hint: r.hint },
    speak: r.riddle,
    options: rng.shuffle(r.options),
    answer: r.answer,
    kind: '谜语',
  }));
}

const FEIHUA_KEYWORDS = ['月', '花', '风', '鸟', '山', '水'];

function buildPoemFun(variant: string, rng: Rng): BankQuizQuestion[] {
  if (variant === 'feihua') {
    const allLines = POEMS.flatMap((p) => p.lines);
    const out: BankQuizQuestion[] = [];
    for (const kw of FEIHUA_KEYWORDS) {
      const withKw = allLines.filter((l) => l.includes(kw)).slice(0, 3);
      const without = rng.shuffle(allLines.filter((l) => !l.includes(kw))).slice(0, 3);
      for (const correct of withKw) {
        out.push({
          prompt: { t: 'feihua', kw },
          speak: '哪句诗里有' + kw + '字',
          options: rng.shuffle([correct, ...without]),
          answer: correct,
          kind: '飞花令',
        });
      }
    }
    return out;
  }
  if (variant === 'order') {
    // 「诗句排序」改成一句一句接龙：题面给出已经排好的前 i 句，选项是剩下的句子，
    // 答案就是紧接着的下一句 —— 单选协议不用改，判定与算星仍然全在服务端。
    const out: BankQuizQuestion[] = [];
    for (const p of POEMS) {
      for (let i = 1; i < p.lines.length; i++) {
        const rest = p.lines.slice(i);
        if (rest.length < 2) continue;
        out.push({
          prompt: { t: 'poemOrder', title: p.title, author: p.author, placed: p.lines.slice(0, i) },
          speak: '《' + p.title + '》接下来是哪一句',
          options: rng.shuffle(rest),
          answer: p.lines[i],
          kind: '诗句排序',
        });
      }
    }
    return out;
  }
  return POEM_PICTURE_Q.map((q) => ({
    prompt: { t: 'poemPicture', hint: q.hint },
    speak: q.hint,
    options: rng.shuffle(q.options),
    answer: q.answer,
    kind: '诗中有画',
  }));
}

function buildWordProblem(rng: Rng): BankQuizQuestion[] {
  return WORD_PROBLEMS.map((p) => ({
    prompt: { t: 'text', text: p.emoji + ' ' + p.text },
    speak: p.text,
    options: rng.shuffle(p.options),
    answer: p.answer,
    kind: '应用题',
  }));
}

function buildOrdinal(rng: Rng): BankQuizQuestion[] {
  return ORDINALS.map((o) => ({
    prompt: { t: 'ordinal', row: o.row, question: o.question },
    speak: o.question,
    options: rng.shuffle(Array.from({ length: o.row.length }, (_, i) => '第' + (i + 1))),
    answer: o.answer,
    kind: '序数',
  }));
}

function buildClockHalf(rng: Rng): BankQuizQuestion[] {
  return CLOCK_HALF.map((c) => {
    const distract = rng
      .shuffle(CLOCK_HALF.filter((x) => x.label !== c.label).map((x) => x.label))
      .slice(0, 3);
    return {
      prompt: { t: 'clock', hour: c.hour },
      speak: '现在是' + c.label,
      options: rng.shuffle([c.label, ...distract]),
      answer: c.label,
      kind: '钟表半时',
    };
  });
}

function buildCompareMore(rng: Rng): BankQuizQuestion[] {
  return COMPARE_MORE.map((c) => ({
    prompt: { t: 'compare', a: c.a, b: c.b },
    speak: c.question,
    options: rng.shuffle(c.options),
    answer: c.answer,
    kind: '比一比',
  }));
}

function buildCalendar(rng: Rng): BankQuizQuestion[] {
  return WEEK_CALENDAR.map((c) => ({
    prompt: { t: 'text', text: c.emoji + ' ' + c.question },
    speak: c.question,
    options: rng.shuffle(c.options),
    answer: c.answer,
    kind: '星期日历',
  }));
}

function buildMultTable(rng: Rng): BankQuizQuestion[] {
  const out: BankQuizQuestion[] = [];
  for (let a = 1; a <= 9; a++) {
    for (let b = 1; b <= 9; b++) {
      const p = a * b;
      const opts1 = [String(p)];
      for (const d of rng.shuffle(Array.from({ length: 81 }, (_, i) => i + 1))) {
        if (opts1.length >= 4) break;
        if (d !== p) opts1.push(String(d));
      }
      out.push({
        prompt: { t: 'text', text: a + ' × ' + b + ' = ?' },
        speak: a + '乘' + b + '等于几',
        options: rng.shuffle(opts1),
        answer: String(p),
        kind: '乘法口诀',
      });
      if (a <= b) {
        const correct = juci(a, b);
        const distract = rng.shuffle(JIUJIU_POOL.filter((x) => x !== correct)).slice(0, 3);
        out.push({
          prompt: { t: 'text', text: a + ' × ' + b + ' 的口诀是？' },
          speak: a + '乘' + b + '的口诀是哪一句',
          options: rng.shuffle([correct, ...distract]),
          answer: correct,
          kind: '乘法口诀',
        });
      }
      const opts3 = [String(b)];
      for (const d of rng.shuffle(Array.from({ length: 9 }, (_, i) => i + 1))) {
        if (opts3.length >= 4) break;
        if (d !== b) opts3.push(String(d));
      }
      out.push({
        prompt: { t: 'text', text: a + ' × ? = ' + p },
        speak: a + '乘几等于' + p,
        options: rng.shuffle(opts3),
        answer: String(b),
        kind: '乘法口诀',
      });
    }
  }
  return out;
}

function buildPhonics(rng: Rng): BankQuizQuestion[] {
  return CVC_WORDS.map((c) => {
    const others = rng
      .shuffle(CVC_WORDS.filter((x) => x.word !== c.word))
      .slice(0, 3)
      .map((x) => x.emoji);
    return {
      prompt: { t: 'phonics', sound: c.sound },
      speakEn: c.word,
      options: rng.shuffle([c.emoji, ...others]),
      answer: c.emoji,
      kind: '自然拼读',
    };
  });
}

function buildSentences(rng: Rng): BankQuizQuestion[] {
  return EN_SENTENCES.map((s) => {
    const parts = s.sentence.split('___');
    return {
      prompt: { t: 'sentenceBlank', before: parts[0] ?? '', after: parts[1] ?? '' },
      speakEn: s.speak,
      options: rng.shuffle(s.options),
      answer: s.answer,
      kind: '英语句型',
    };
  });
}

function buildListenPic(rng: Rng): BankQuizQuestion[] {
  return LISTEN_PICS.map((p) => {
    const others = LISTEN_PICS.filter((x) => x.emoji !== p.emoji);
    const distract = rng
      .shuffle(others)
      .slice(0, 3)
      .map((x) => x.emoji);
    return {
      prompt: { t: 'text', text: '🔊 听到什么，选对应的图片' },
      speakEn: p.word,
      options: rng.shuffle([p.emoji, ...distract]),
      answer: p.emoji,
      kind: '听音选图',
    };
  });
}

function buildInitialSound(rng: Rng): BankQuizQuestion[] {
  const out: BankQuizQuestion[] = [];
  for (const group of INITIAL_GROUPS) {
    for (const [word, emoji, sound] of group) {
      out.push({
        prompt: { t: 'text', text: '🔊 哪个单词以 /' + sound + '/ 开头？' },
        speakEn: word,
        options: rng.shuffle(group.map(([, e]) => e)),
        answer: emoji,
        kind: '首音辨析',
      });
    }
  }
  return out;
}

const POOL_BUILDERS: Record<string, (variant: string, rng: Rng) => BankQuizQuestion[]> = {
  'word-form': (_v, rng) => buildWordForm(rng),
  'pinyin-blend': (_v, rng) => buildPinyinBlend(rng),
  reading: (_v, rng) => buildReading(rng),
  antonyms: (_v, rng) => buildAntonyms(rng),
  proverbs: (_v, rng) => buildProverbs(rng),
  quantifiers: (_v, rng) => buildQuantifiers(rng),
  riddles: (_v, rng) => buildRiddles(rng),
  'poem-fun': (v, rng) => buildPoemFun(v, rng),
  'word-problem': (_v, rng) => buildWordProblem(rng),
  ordinal: (_v, rng) => buildOrdinal(rng),
  'clock-half': (_v, rng) => buildClockHalf(rng),
  'compare-more': (_v, rng) => buildCompareMore(rng),
  calendar: (_v, rng) => buildCalendar(rng),
  'mult-table': (_v, rng) => buildMultTable(rng),
  phonics: (_v, rng) => buildPhonics(rng),
  sentences: (_v, rng) => buildSentences(rng),
  'en-listen-pic': (_v, rng) => buildListenPic(rng),
  'en-initial': (_v, rng) => buildInitialSound(rng),
};

/** 按 (模块, 变体, 种子) 生成一轮题目；未知模块返回 null。同一组入参结果永远一致。 */
export function buildQuizRun(
  moduleKey: string,
  variant: string | undefined,
  seed: number
): BankQuizQuestion[] | null {
  if (!SERVER_QUIZ_MODULES[moduleKey]) return null;
  const v = normalizeQuizVariant(moduleKey, variant);
  const rng = makeRng(seed);
  const pool = POOL_BUILDERS[moduleKey](v, rng);
  const count = resolveQuizRoundSize(moduleKey, v) ?? pool.length;
  return rng.shuffle(pool).slice(0, Math.min(count, pool.length));
}

/** 去掉答案后的公开题面。 */
export function toPublicQuestion(q: BankQuizQuestion): PublicQuizQuestion {
  return {
    prompt: q.prompt,
    speak: q.speak,
    speakEn: q.speakEn,
    options: q.options,
    kind: q.kind,
    chapter: q.chapter,
  };
}

export const QUIZ_GAME_SUBJECT: Record<string, 'chinese' | 'math' | 'english'> = Object.fromEntries(
  Object.entries(SERVER_QUIZ_MODULES).map(([k, v]) => [k, v.subject])
);
