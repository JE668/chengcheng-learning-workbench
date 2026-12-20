import { describe, expect, it } from 'vitest';
import {
  beatMissTag,
  binMissTag,
  chainHeadTag,
  letterCaseTag,
  panelTag,
  pinyinToneTag,
  sudokuCellTag,
} from './miss-tags';

describe('关卡型游戏的失误点标签', () => {
  it('拼音卡按声调分', () => {
    expect(pinyinToneTag('mā')).toBe('第 1 声');
    expect(pinyinToneTag('hǎo')).toBe('第 3 声');
    expect(pinyinToneTag('xiǎo')).toBe('第 3 声');
    expect(pinyinToneTag('rén')).toBe('第 2 声');
    expect(pinyinToneTag('shui')).toBe('轻声');
  });

  it('字母按大小写分', () => {
    expect(letterCaseTag('A')).toBe('大写字母');
    expect(letterCaseTag('a')).toBe('小写字母');
  });

  it('接龙点名要接的尾字', () => {
    expect(chainHeadTag({ prompt: '今天天气真好' })).toBe('接「好」');
    expect(chainHeadTag({ prompt: '' })).toBe('接龙');
  });

  it('找茬点名看错哪一边', () => {
    expect(panelTag('l')).toBe('看错左边');
    expect(panelTag('r')).toBe('看错右边');
  });

  it('听音从第几拍记错', () => {
    expect(beatMissTag([1, 2, 3], [1, 0, 3])).toBe('第 2 拍');
    expect(beatMissTag([1, 2, 3], [1, 2, 3])).toBe('全对');
    expect(beatMissTag([1, 2, 3], [1, 2])).toBe('全对');
  });

  it('数独点名哪一宫（9×9 与 4×4 两套名字）', () => {
    expect(sudokuCellTag(4, 4, 9, 3, 3)).toBe('中宫');
    expect(sudokuCellTag(0, 0, 9, 3, 3)).toBe('左上宫');
    expect(sudokuCellTag(8, 8, 9, 3, 3)).toBe('右下宫');
    expect(sudokuCellTag(0, 3, 4, 2, 2)).toBe('右上宫');
    expect(sudokuCellTag(3, 0, 4, 2, 2)).toBe('左下宫');
  });

  it('分拣点名放错到哪个筐', () => {
    expect(binMissTag('生鲜')).toBe('放错「生鲜」');
    expect(binMissTag('')).toBe('放错货箱');
  });

  it('每个标签都够短，能塞进徽标', () => {
    const all = [
      pinyinToneTag('mā'),
      letterCaseTag('A'),
      chainHeadTag({ prompt: '天空' }),
      panelTag('r'),
      beatMissTag([1], [2]),
      sudokuCellTag(8, 8, 9, 3, 3),
      binMissTag('生鲜'),
    ];
    for (const t of all) expect(Array.from(t).length).toBeLessThanOrEqual(8);
  });
});

// 「加了字段不等于接上了」：这里逐个真组件查一遍，确认标签真被塞进 answer()。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WIRED: Array<[string, string]> = [
  ['PinyinEliminate', 'pinyinToneTag'],
  ['LetterAdventure', 'letterCaseTag'],
  ['WordChain', 'chainHeadTag'],
  ['SpotDifference', 'panelTag'],
  ['SoundMemory', 'beatMissTag'],
  ['SudokuIsle', 'sudokuCellTag'],
  ['ParcelSort', 'binMissTag'],
];

describe('七个关卡型游戏真把失误点喂给了复盘', () => {
  for (const [name, fn] of WIRED) {
    it(name + ' 用 ' + fn + ' 标失误点', () => {
      const src = readFileSync(join(process.cwd(), 'src/components/games', name + '.tsx'), 'utf8');
      expect(src).toContain("from '@/lib/game-rules/miss-tags'");
      expect(src).toMatch(new RegExp('answer\\([^;]*' + fn + '\\('));
    });
  }
});
