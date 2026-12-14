/**
 * 拼音数据读音守卫。
 *
 * 背景：拼音卡片朗读走 `speakPinyin(syllable, tone, han)`，而它**只用 han 去读**，
 * tone 只是显示用 —— 表里放哪个汉字，孩子就听到哪个音。
 * 之前 b 的代表字是「爸 bà」、sh 是「师 shī」、o 的三声是「噢 ō」、ye 的一声是「耶 yé」，
 * 页面就真的把 b 读成「爸」。这里把每个借音汉字的读音钉死，改数据前先过这一关。
 *
 * 读音用 tone3 记法（a1 / zhī→zhi1），与 pypinyin 0.55 的默认读音校对；
 * 多音字要它读别的音时，写进 SPECIAL 并注明理由，不靠默认值碰运气。
 */
import { describe, expect, it } from 'vitest';

import { PINYIN_GROUPS, PINYIN_HAN, PINYIN_TONES, applyTone } from '../study-data';

// 借音汉字 → pypinyin 默认读音。
const READINGS: Record<string, string> = {
  七: 'qi1', 丝: 'si1', 中: 'zhong1', 也: 'ye3',
  云: 'yun2', 五: 'wu3', 优: 'you1', 佛: 'fu2',
  傲: 'ao4', 允: 'yun3', 冤: 'yuan1', 凹: 'ao1',
  制: 'zhi4', 勒: 'lei1', 印: 'yin4', 史: 'shi3',
  叶: 'ye4', 吃: 'chi1', 吴: 'wu2', 哀: 'ai1',
  哥: 'ge1', 哦: 'o2', 啊: 'a', 喔: 'o1',
  喝: 'he1', 四: 'si4', 因: 'yin1', 圆: 'yuan2',
  坡: 'po1', 夜: 'ye4', 奥: 'ao4', 姨: 'yi2',
  威: 'wei1', 婀: 'e1', 子: 'zi', 字: 'zi4',
  安: 'an1', 屋: 'wu1', 引: 'yin3', 影: 'ying3',
  得: 'de2', 思: 'si1', 恩: 'en1', 恶: 'e4',
  意: 'yi4', 挨: 'ai1', 摸: 'mo1', 日: 'ri4',
  昂: 'ang2', 是: 'shi4', 晕: 'yun1', 月: 'yue4',
  椅: 'yi3', 椰: 'ye1', 次: 'ci4', 欧: 'ou1',
  此: 'ci3', 死: 'si3', 温: 'wen1', 熬: 'ao2',
  爱: 'ai4', 爷: 'ye2', 物: 'wu4', 特: 'te4',
  狮: 'shi1', 玉: 'yu4', 玻: 'bo1', 直: 'zhi2',
  知: 'zhi1', 矮: 'ai3', 石: 'shi2', 硬: 'ying4',
  科: 'ke1', 约: 'yue1', 纸: 'zhi3', 耳: 'er3',
  英: 'ying1', 衣: 'yi1', 袄: 'ao3', 西: 'xi1',
  讷: 'ne4', 词: 'ci2', 诗: 'shi1', 诶: 'ei2',
  资: 'zi1', 赤: 'chi4', 迂: 'yu1', 迎: 'ying2',
  运: 'yun4', 远: 'yuan3', 迟: 'chi2', 银: 'yin2',
  阿: 'a1', 院: 'yuan4', 雌: 'ci2', 雨: 'yu3',
  鞥: 'eng1', 音: 'yin1', 饿: 'e4', 鱼: 'yu2',
  鸡: 'ji1', 鹅: 'e2', 鹰: 'ying1', 齿: 'chi3',
};

// 多音字在特定声调槽位里「我们要它读的音」。
// 哦：ó 是疑问，ò 才是领悟，四声槽位要 ò；恶：ě 只出现在「恶心」；
// 挨：ái 在「挨打」；子：zǐ 在「子女」（默认读轻声 zi）。
const SPECIAL: Record<string, string> = { o4: 'o4', e3: 'e3', ai2: 'ai2', zi3: 'zi3' };

const TONE_MARKED = 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const PLAIN = ['a', 'e', 'i', 'o', 'u', 'ü'];

/** 把带调拼音拆成「不带调的音节 + 声调」，也接受 pypinyin 的 tone3 数字写法。 */
function parseReading(py: string): { base: string; tone: number } {
  let base = '';
  let tone = 0;
  for (const ch of py) {
    const i = TONE_MARKED.indexOf(ch);
    if (i >= 0) {
      tone = (i % 4) + 1;
      base += PLAIN[Math.floor(i / 4)];
    } else {
      base += ch;
    }
  }
  const m = /([1-5])$/.exec(base);
  if (m && tone === 0) {
    tone = Number(m[1]);
    base = base.slice(0, -1);
  }
  return { base, tone };
}

const INITIAL_LIKE = new Set(['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w']);

/* 零声母韵母单独成音节的写法：i→yi、u→wu、ui→wei… */
const FINAL_ALIAS: Record<string, string> = {
  i: 'yi', u: 'wu', ü: 'yu', ui: 'wei', iu: 'you', ie: 'ye', üe: 'yue',
  in: 'yin', un: 'wen', ün: 'yun', ing: 'ying', ong: 'zhong',
};

describe('拼音声调表的借音汉字', () => {
  it('⚠️ 每个非空汉字必须真的读成「音节 + 该声调」', () => {
    const bad: string[] = [];
    for (const [base, forms] of Object.entries(PINYIN_TONES)) {
      forms.forEach((ch, idx) => {
        if (!ch) return;
        const slot = `${base}${idx + 1}`;
        const got = READINGS[ch];
        // 默认读音对得上就算过；对不上时，只认 SPECIAL 里登记过的「同字异读」
        if (got !== slot && SPECIAL[slot] !== slot) {
          bad.push(`${slot} ${ch} → ${got ?? '未登记'}`);
        }
      });
    }
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });

  it('⚠️ applyTone 生成的调号必须与汉字所在声调一致（防错位一格）', () => {
    const bad: string[] = [];
    for (const [base, forms] of Object.entries(PINYIN_TONES)) {
      forms.forEach((ch, idx) => {
        if (!ch) return;
        const marked = applyTone(base, idx + 1);
        const { base: plain, tone } = parseReading(marked);
        if (plain !== base || tone !== idx + 1) bad.push(`${base}${idx + 1} → ${marked}`);
      });
    }
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });
});

describe('拼音卡片代表汉字的读音', () => {
  it('⚠️ PINYIN_HAN 的汉字读音必须落回自己的键', () => {
    const bad: string[] = [];
    for (const [key, ch] of Object.entries(PINYIN_HAN)) {
      const { base } = parseReading(READINGS[ch] ?? '');
      const ok = INITIAL_LIKE.has(key) ? base.startsWith(key) : base === (FINAL_ALIAS[key] ?? key);
      if (!ok) bad.push(`${key} → ${ch}（读 ${READINGS[ch] ?? '未登记'}）`);
    }
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });

  it('⚠️ 声母代表字必须是呼读音，不能拿词首字充数（b 读「玻」不读「爸」）', () => {
    const WRONG: Record<string, string[]> = { b: ['爸'], m: ['妈'], d: ['大'], n: ['拿'], l: ['拉'], z: ['字'], c: ['词'], sh: ['师'] };
    const bad = Object.entries(WRONG)
      .filter(([key, chars]) => chars.includes(PINYIN_HAN[key]))
      .map(([key]) => key);
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });
});

describe('拼音例词的注音', () => {
  const HANZI = /^[\u4e00-\u9fa5]+$/;

  it('⚠️ 例词里汉字个数必须等于拼音个数（防「天安门 ān」这种错位）', () => {
    const bad: string[] = [];
    for (const group of PINYIN_GROUPS) {
      for (const item of group.items) {
        for (const ex of item.examples) {
          const tokens = ex.split(' ').filter(Boolean);
          const hz = tokens.filter((t) => HANZI.test(t)).reduce((n, t) => n + t.length, 0);
          const py = tokens.filter((t) => !HANZI.test(t));
          if (hz !== py.length) bad.push(`${item.pinyin} 的例词「${ex}」：${hz} 个汉字 / ${py.length} 个拼音`);
        }
      }
    }
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });

  it('⚠️ 首个例词的声调必须等于该字母标注的声调', () => {
    const bad: string[] = [];
    for (const group of PINYIN_GROUPS) {
      for (const item of group.items) {
        if (!item.tone) continue;
        const first = item.examples[0] ?? '';
        const py = first.split(' ').filter((t) => t && !HANZI.test(t));
        const tone = py.length ? parseReading(py[0]).tone : 0;
        if (tone !== item.tone) bad.push(`${item.pinyin}（标 ${item.tone} 声）首个例词「${first}」`);
      }
    }
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });
});
