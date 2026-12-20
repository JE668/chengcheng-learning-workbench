/**
 * 失误点标签：给「关卡型」游戏用（消消乐 / 字母大冒险 / 接龙 / 找茬 / 听音 / 数独 / 分拣）。
 *
 * 这些游戏没有「题型」，复盘要指的不是题型，而是错在哪一下：第几拍记错、哪一格填错、
 * 看错哪一边。标签照样喂给 ga.answer(ok, tag)，于是复盘、成长册、练习局全部复用。
 *
 * ⚠️ 纯函数、无副作用：服务端重放校验不读标签，所以这里不进 game-verify。
 */

const TONE_MARKS: Array<[string, number]> = [
  ['āēīōūǖ', 1],
  ['áéíóúǘ', 2],
  ['ǎěǐǒǔǚ', 3],
  ['àèìòùǜ', 4],
];

/** 拼音卡上的声调：'第 3 声' / '轻声'（没标调就当轻声）。 */
export function pinyinToneTag(text: string): string {
  for (const [chars, tone] of TONE_MARKS) {
    for (const ch of chars) {
      if (text.includes(ch)) return '第 ' + tone + ' 声';
    }
  }
  return '轻声';
}

/** 字母大小写：大小写混着练最容易乱，复盘要能点名。 */
export function letterCaseTag(text: string): string {
  return text === text.toUpperCase() ? '大写字母' : '小写字母';
}

/** 接龙接的是哪个尾字：'接「天」'。 */
export function chainHeadTag(q: { prompt: string }): string {
  const last = q.prompt.slice(-1);
  return last ? '接「' + last + '」' : '接龙';
}

/** 找茬看错的是哪一边。 */
export function panelTag(panel: 'l' | 'r'): string {
  return panel === 'l' ? '看错左边' : '看错右边';
}

/** 听音记序：从第几拍开始记错（都记对就是全对）。 */
export function beatMissTag(seq: readonly number[], input: readonly number[]): string {
  const n = Math.min(seq.length, input.length);
  for (let i = 0; i < n; i += 1) {
    if (seq[i] !== input[i]) return '第 ' + (i + 1) + ' 拍';
  }
  return '全对';
}

const BOX_NAMES_9 = [
  '左上宫',
  '上宫',
  '右上宫',
  '左宫',
  '中宫',
  '右宫',
  '左下宫',
  '下宫',
  '右下宫',
];
const BOX_NAMES_4 = ['左上宫', '右上宫', '左下宫', '右下宫'];

/** 数独：填错的是哪一宫（宫里互相牵制，孩子最常在这一宫反复错）。 */
export function sudokuCellTag(
  row: number,
  col: number,
  size: number,
  boxRows: number,
  boxCols: number
): string {
  const by = Math.floor(row / Math.max(1, boxRows));
  const bx = Math.floor(col / Math.max(1, boxCols));
  const cols = Math.max(1, Math.floor(size / Math.max(1, boxCols)));
  if (boxRows * boxCols === 9)
    return BOX_NAMES_9[by * cols + bx] ?? '第 ' + (by * cols + bx + 1) + ' 宫';
  if (boxRows * boxCols === 4)
    return BOX_NAMES_4[by * cols + bx] ?? '第 ' + (by * cols + bx + 1) + ' 宫';
  return '第 ' + (by * cols + bx + 1) + ' 宫';
}

/** 分拣：放错到哪个筐。 */
export function binMissTag(name: string): string {
  return name ? '放错「' + name + '」' : '放错货箱';
}
