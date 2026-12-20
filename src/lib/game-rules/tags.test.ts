import { describe, expect, it } from 'vitest';
import { targetTag } from './math-challenge';
import { clockTag, type ClockRound } from './clock-shop';
import { moneyTag, type MoneyRound } from './money-shop';
import { oralTag, type OralQuestion } from './oral-master';
import { toneTag, type ToneWord } from './tone-detective';
import { pairTag } from './character-match';
import { balanceTag, type BalanceRound } from './compare-balance';
import { defenseTag, type DefenseQuestion } from './castle-defense';
import { idiomTag, type IdiomRound } from './idiom-duel';
import { spellTag, type Q } from './pinyin-spell';
import { kindTag, type Q as TenQ } from './make-ten';
import { countTag } from './count-challenge';
import { angleTag } from './angle-magic';
import { radicalTag, type SignWord } from './hanzi-signshop';
import { hopTag } from './number-hop';

// 复盘里的「薄弱题型」靠这些标签聚合。标签必须短、稳定、孩子看得懂，
// 且同一类题在任何一档都落到同一个标签上（否则复盘会碎成十几行）。

describe('game-rules: 复盘题型标签', () => {
  it('凑数关按目标数分', () => {
    expect(targetTag(10)).toBe('凑 10');
    expect(targetTag(20)).toBe('凑 20');
  });

  it('认钟按分针分整点/半点/几时几分', () => {
    const mk = (minute: number) => ({ hour: 3, minute }) as ClockRound;
    expect(clockTag(mk(0))).toBe('整点');
    expect(clockTag(mk(30))).toBe('半点');
    expect(clockTag(mk(5))).toBe('几时几分');
  });

  it('找零按要不要跨元角分', () => {
    const mk = (change: number) => ({ change }) as MoneyRound;
    expect(moneyTag(mk(500))).toBe('整元找零');
    expect(moneyTag(mk(35))).toBe('几角找零');
    expect(moneyTag(mk(265))).toBe('元角一起找');
  });

  it('口算按算式符号分加法/减法/乘法', () => {
    const mk = (prompt: string) => ({ prompt }) as OralQuestion;
    expect(oralTag(mk('7 + 8'))).toBe('加法');
    expect(oralTag(mk('9 - 3'))).toBe('减法');
    expect(oralTag(mk('4 × 6'))).toBe('乘法口诀');
  });

  it('声调按第几声分', () => {
    const mk = (tone: number) => ({ tone }) as ToneWord;
    expect(toneTag(mk(1))).toBe('第 1 声');
    expect(toneTag(mk(4))).toBe('第 4 声');
  });

  it('配牌按汉字对/词语对分', () => {
    expect(pairTag('char')).toBe('汉字配对');
    expect(pairTag('word')).toBe('词语配对');
  });

  it('天平按差几颗分两档', () => {
    const mk = (deficit: number) => ({ deficit }) as BalanceRound;
    expect(balanceTag(mk(1))).toBe('差一两颗');
    expect(balanceTag(mk(2))).toBe('差一两颗');
    expect(balanceTag(mk(5))).toBe('差三颗以上');
  });

  it('守城按题面符号分四则', () => {
    const mk = (text: string) => ({ text }) as DefenseQuestion;
    expect(defenseTag(mk('24 + 17 = ?'))).toBe('加法');
    expect(defenseTag(mk('52 - 18 = ?'))).toBe('减法');
    expect(defenseTag(mk('23 × 4 = ?'))).toBe('乘法');
    expect(defenseTag(mk('84 ÷ 6 = ?'))).toBe('除法');
  });

  it('成语按缺的是第几个字分', () => {
    const mk = (blank: number) => ({ word: { blank } }) as IdiomRound;
    expect(idiomTag(mk(0))).toBe('补第 1 个字');
    expect(idiomTag(mk(3))).toBe('补第 4 个字');
  });

  it('拼音拼读按第几声分', () => {
    const mk = (t: number) => ({ t }) as Q;
    expect(spellTag(mk(0))).toBe('第 1 声');
    expect(spellTag(mk(2))).toBe('第 3 声');
  });

  it('凑十阵按题型分五种', () => {
    const mk = (kind: TenQ['kind']) => ({ kind }) as TenQ;
    expect(kindTag(mk('compose'))).toBe('凑十法');
    expect(kindTag(mk('break'))).toBe('破十法');
    expect(kindTag(mk('carry'))).toBe('进位加');
    expect(kindTag(mk('borrow'))).toBe('退位减');
    expect(kindTag(mk('mixed'))).toBe('混合');
  });

  it('数数按一个一个数 / 跳着数分', () => {
    expect(countTag({ type: 'count' })).toBe('一个一个数');
    expect(countTag({ type: 'skip' })).toBe('跳着数');
  });

  it('量角按锐角/直角/钝角分', () => {
    expect(angleTag({ target: 30 })).toBe('锐角');
    expect(angleTag({ target: 90 })).toBe('直角');
    expect(angleTag({ target: 150 })).toBe('钝角');
  });

  it('汉字招牌按考哪个偏旁分', () => {
    expect(radicalTag({ left: 'water' } as SignWord)).toBe('三点水');
    expect(radicalTag({ left: 'heart' } as SignWord)).toBe('竖心旁');
    expect(radicalTag({ left: 'no-such' } as SignWord)).toBe('偏旁');
  });

  it('青蛙跳按站牌范围分', () => {
    expect(hopTag({ target: 8 })).toBe('十以内');
    expect(hopTag({ target: 17 })).toBe('二十以内');
    expect(hopTag({ target: 33 })).toBe('更大的数');
  });

  it('标签都不长，复盘一行放得下', () => {
    const all = [
      targetTag(10),
      clockTag({ hour: 3, minute: 5 } as ClockRound),
      moneyTag({ change: 265 } as MoneyRound),
      oralTag({ prompt: '4 × 6' } as OralQuestion),
      toneTag({ tone: 3 } as ToneWord),
      pairTag('char'),
      balanceTag({ deficit: 1 } as BalanceRound),
      defenseTag({ text: '84 ÷ 6 = ?' } as DefenseQuestion),
      idiomTag({ word: { blank: 1 } } as IdiomRound),
      spellTag({ t: 3 } as Q),
      kindTag({ kind: 'mixed' } as TenQ),
      countTag({ type: 'skip' }),
      angleTag({ target: 90 }),
      radicalTag({ left: 'heart' } as SignWord),
      hopTag({ target: 33 }),
    ];
    for (const t of all) {
      expect(t.length).toBeLessThanOrEqual(8);
    }
  });
});
