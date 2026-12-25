// 大厅固定站位的 7 位角色快照（乐美 + 六位 S1 皇室萌可）。
// 故意在这里写成轻量常量：不要从 @/lib/moko-collection 或 @/lib/moko 引入，
// 否则整份 150 条图鉴与主数据会打进 /castle 首屏 chunk（性能预算 790KB 很紧）。
// 若图鉴文案调整，请同步这里的 line / item / img。
export interface LineupSlotData {
  key: string;
  name: string;
  img: string;
  emoji: string;
  line: string;
  item?: string;
  /** 站位（相对舞台的百分比，左上角为原点；组件内部再做 translate 居中） */
  x: number;
  y: number;
  size: number;
  host?: boolean;
}

const ROYAL_DIR = '/moko/collection/01_%E7%9A%87%E5%AE%A4%E8%90%8C%E5%8F%AF/';

export const HALL_LINEUP_SLOTS: LineupSlotData[] = [
  {
    key: 'lemei',
    name: '乐美公主',
    img: '/moko/lemei.webp',
    emoji: '👑',
    line: '一起用萌可镜盒捕捉萌可吧！',
    item: '萌可镜盒',
    x: 50,
    y: 18,
    size: 76,
    host: true,
  },
  {
    key: 'col_01_爱心萌可_render',
    name: '爱心萌可',
    img: ROYAL_DIR + '%E7%88%B1%E5%BF%83%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '啾~ 我是爱心萌可，爱心光波！',
    item: '✨ 魔法道具',
    x: 16,
    y: 44,
    size: 64,
  },
  {
    key: 'col_01_正正萌可_render',
    name: '正正萌可',
    img: ROYAL_DIR + '%E6%AD%A3%E6%AD%A3%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '敬礼！我是正正萌可，无所畏惧！',
    item: '✨ 魔法道具',
    x: 34,
    y: 28,
    size: 56,
  },
  {
    key: 'col_01_勇气萌可_render',
    name: '勇气萌可',
    img: ROYAL_DIR + '%E5%8B%87%E6%B0%94%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '哈哈，我是勇气萌可，冲呀！',
    item: '✨ 魔法道具',
    x: 66,
    y: 28,
    size: 56,
  },
  {
    key: 'col_01_盼盼萌可_render',
    name: '盼盼萌可',
    img: ROYAL_DIR + '%E7%9B%BC%E7%9B%BC%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '锵锵，我是盼盼萌可，希望满满！',
    item: '✨ 魔法道具',
    x: 84,
    y: 44,
    size: 64,
  },
  {
    key: 'col_01_唱唱萌可_render',
    name: '唱唱萌可',
    img: ROYAL_DIR + '%E5%94%B1%E5%94%B1%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '啦啦~ 我是唱唱萌可，唱给世界听！',
    item: '✨ 魔法道具',
    x: 36,
    y: 72,
    size: 60,
  },
  {
    key: 'col_01_幸福萌可_render',
    name: '幸福萌可',
    img: ROYAL_DIR + '%E5%B9%B8%E7%A6%8F%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '👑',
    line: '幸福~ 我是幸福萌可，甜甜满满！',
    item: '✨ 魔法道具',
    x: 64,
    y: 72,
    size: 60,
  },
];
