import { parseBoard, type Board } from './board';

/**
 * 残局对战的关卡：孩子执红，萌可执黑（引擎应手），目标是把黑方将死。
 *
 * 为什么从残局开始而不是直接下整盘：整盘要背开局、算中局，孩子学完 26 节课也下不完；
 * 残局只有两三枚子，每一步的因果都看得见，「把将赶到边上」这种思路能当场学会。
 *
 * goal 是红方的步数上限（红走一手算一步），按引擎自己下出来的手数再放宽几手，
 * 留出孩子试错的余地；超了就重来，不扣分也不记成绩。
 */
export interface Endgame {
  id: string;
  title: string;
  tag: string;
  desc: string;
  /** 开局盘面，r=0 黑方底线，r=9 红方底线 */
  board: string[];
  /** 红方步数上限 */
  goal: number;
  /** 萌可开局那句台词 */
  enemy: string;
  /** 卡住时给的思路，不直接说走法 */
  hint: string;
}

const R = '.........';

export const ENDGAMES: Endgame[] = [
  {
    id: 'endgame-rook',
    title: '单车擒孤将',
    tag: '单车',
    desc: '红方一车一帅，黑方只剩一个将。两步之内就能将死——先想想帅站在哪一路最管用。',
    board: [R, R, '...k.....', R, R, R, R, R, R, 'R....K...'],
    goal: 8,
    enemy: '我就一个将，你还真不一定抓得住我。',
    hint: '帅站在五路，把中路封住；车沿着将所在的那一路下去，他连躲的地方都没有。',
  },
  {
    id: 'endgame-elephant',
    title: '车破单象',
    tag: '车 vs 象',
    desc: '黑方多了一个象护驾。象只能走田字，先把将赶离象的保护圈。',
    board: ['..b.k....', R, R, R, R, R, R, R, R, 'R..K.....'],
    goal: 12,
    enemy: '我有象守着呢，你慢慢来。',
    hint: '象护着中路，将就敢待在中间。先把车挪到将的同一路将军，逼他离开象。',
  },
  {
    id: 'endgame-double-rook',
    title: '双车夹宫',
    tag: '双车',
    desc: '两辆车夹住九宫，黑方还有个士。士只能斜走一格，把两条线一夹就动不了了。',
    board: ['...ak....', '...k.....', R, R, R, R, R, R, R, 'RR.K.....'],
    goal: 12,
    enemy: '两个车？我有士挡着，不怕。',
    hint: '一个车封住一条路，另一个车跟着将军；士挡不住两条路一起压。',
  },
];

export function endgameById(id: string): Endgame | undefined {
  return ENDGAMES.find((e) => e.id === id);
}

export function endgameBoard(e: Endgame): Board {
  return parseBoard(e.board);
}
