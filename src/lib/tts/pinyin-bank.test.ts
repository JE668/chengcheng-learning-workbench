// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  hasPinyinClip,
  hanReading,
  parsePinyin,
  pinyinBankKeys,
  pinyinBankRev,
  pinyinClipUrl,
  resolvePinyinClip,
} from './pinyin-bank';
import { PINYIN_BLEND, PINYIN_HAN, PINYIN_TONES } from '@/lib/study-data/pinyin';
import { TONE_WORDS } from '@/lib/game-rules/tone-detective';

describe('拼音单音节音素库 · 解析', () => {
  it('拆音节：调号 / ü→v / 末尾数字 / 大小写', () => {
    expect(parsePinyin('mā')).toEqual({ base: 'ma', tone: 1 });
    expect(parsePinyin('má')).toEqual({ base: 'ma', tone: 2 });
    expect(parsePinyin('mǎ')).toEqual({ base: 'ma', tone: 3 });
    expect(parsePinyin('mà')).toEqual({ base: 'ma', tone: 4 });
    expect(parsePinyin('ma')).toEqual({ base: 'ma', tone: 0 });
    expect(parsePinyin('nǚ')).toEqual({ base: 'nv', tone: 3 });
    expect(parsePinyin('lüè')).toEqual({ base: 'lve', tone: 4 });
    expect(parsePinyin('ma3')).toEqual({ base: 'ma', tone: 3 });
    expect(parsePinyin('Bā')).toEqual({ base: 'ba', tone: 1 });
  });

  it('显式声调 + 无调音节（PinyinSpell 的 q.target 是带调的，仍应算对）', () => {
    expect(resolvePinyinClip('ma', 3)).toBe('ma3');
    expect(resolvePinyinClip('mǎ', 3)).toBe('ma3');
    expect(resolvePinyinClip('ba', 4)).toBe('ba4');
    expect(resolvePinyinClip('nv', 3)).toBe('nv3');
  });

  it('音节自带调号（pinyin-quest 的 bái 这类）', () => {
    expect(resolvePinyinClip('bái', 0)).toBe('bai2');
    expect(resolvePinyinClip('xué', 0)).toBe('xue2');
    expect(resolvePinyinClip('shuǐ', 0)).toBe('shui3');
  });

  it('tone=0 且音节无调时用借音汉字推（pinyin-blend 的 ba + 八）', () => {
    expect(resolvePinyinClip('ba', 0, '八')).toBe('ba1');
    expect(resolvePinyinClip('ba', 0, '爸')).toBe('ba4');
    expect(resolvePinyinClip('ma', 0, '妈')).toBe('ma1');
    expect(resolvePinyinClip('hu', 0, '虎')).toBe('hu3');
  });

  it('轻声字没有独立条目时按一声读（啊 a5 → a1）；声母卡 l 的「勒」读 le4', () => {
    expect(resolvePinyinClip('a', 0, '啊')).toBe('a1');
    expect(resolvePinyinClip('l', 0, '勒')).toBe('le4');
  });

  it('零声母 ü 用借音汉字得到真实读音 yu（不再念不存在的 v3）', () => {
    expect(resolvePinyinClip('ü', 0, '鱼')).toBe('yu2');
    expect(resolvePinyinClip('ü', 3, '雨')).toBe('yu3');
  });

  it('算不出来的返回 null（调用方回退旧借音方案）', () => {
    expect(resolvePinyinClip('ma', 0)).toBeNull();
    expect(resolvePinyinClip('zzz', 2)).toBeNull();
    expect(resolvePinyinClip('ma', 0, '〇')).toBeNull();
  });

  it('hanReading 取汉字默认读音', () => {
    expect(hanReading('妈')).toEqual({ base: 'ma', tone: 1 });
    expect(hanReading('爸')).toEqual({ base: 'ba', tone: 4 });
    expect(hanReading('鱼')).toEqual({ base: 'yu', tone: 2 });
    expect(hanReading('龘')).toBeNull();
  });
});

describe('拼音单音节音素库 · 资产', () => {
  it('清单与落盘一致：每个 key 都有一条像样的 mp3', () => {
    const keys = pinyinBankKeys();
    expect(keys.length).toBeGreaterThanOrEqual(1300);
    const missing: string[] = [];
    const tiny: string[] = [];
    for (const key of keys) {
      expect(key).toMatch(/^[a-z]+[1-4]$/);
      const file = join(process.cwd(), 'public', 'audio', 'pinyin', key + '.mp3');
      if (!existsSync(file)) {
        missing.push(key);
        continue;
      }
      if (statSync(file).size < 1024) tiny.push(key);
    }
    expect(missing).toEqual([]);
    expect(tiny).toEqual([]);
    expect(pinyinBankRev()).toMatch(/^[0-9a-f]{8}$/);
    expect(pinyinClipUrl('ma3')).toBe('/audio/pinyin/ma3.mp3?v=' + pinyinBankRev());
  });

  it('四声都有：ma / ba / shi / yi 的 1-4 声全在库里', () => {
    for (const syl of ['ma', 'ba', 'shi', 'yi', 'xue', 'ni']) {
      for (let t = 1; t <= 4; t++) expect(hasPinyinClip(syl + t), syl + t).toBe(true);
    }
  });
});

describe('拼音单音节音素库 · 页面数据全覆盖', () => {
  it('声调烤炉的每个词都有音素条目', () => {
    const miss = TONE_WORDS.filter((w) => !resolvePinyinClip(w.syl, w.tone, w.han));
    expect(miss.map((w) => w.id)).toEqual([]);
  });

  it('拼读卡（PINYIN_BLEND）的每个例字都能落到声调正确的音节', () => {
    const miss = PINYIN_BLEND.filter((b) => !resolvePinyinClip(b.syllable, 0, b.word));
    expect(miss.map((b) => b.syllable + b.word)).toEqual([]);
  });

  it('声母/韵母卡（PINYIN_HAN）全部可播；声调切换（PINYIN_TONES）覆盖率 ≥ 95%', () => {
    const hanMiss = Object.keys(PINYIN_HAN).filter(
      (syl) => !resolvePinyinClip(syl, 0, PINYIN_HAN[syl])
    );
    expect(hanMiss).toEqual([]);
    let total = 0;
    const toneMiss: string[] = [];
    for (const [syl, hans] of Object.entries(PINYIN_TONES)) {
      hans.forEach((han, i) => {
        if (!han) return;
        total++;
        if (!resolvePinyinClip(syl, i + 1, han)) toneMiss.push(syl + (i + 1) + ':' + han);
      });
    }
    expect(total).toBeGreaterThan(20);
    expect(toneMiss.length / total).toBeLessThanOrEqual(0.05);
  });
});
