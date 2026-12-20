// 故事页系列分组用的轻量元数据（不进整本 story.ts，省客户端包体积）+ 分组纯函数
export const SERIES_ORDER = [
  'guide',
  'royal',
  'mo',
  'key',
  'jewel',
  'sweetie',
  'star',
  'princess',
  'prince',
  'legend',
  'villain',
] as const;

export const SERIES_LABEL: Record<string, string> = {
  guide: '引导萌可',
  royal: '皇室萌可',
  mo: '魔方萌可',
  key: '钥匙萌可',
  jewel: '闪亮宝石萌可',
  sweetie: '魔法甜心萌可',
  star: '闪耀流星萌可',
  princess: '闪亮公主萌可',
  prince: '王子萌可',
  legend: '传奇萌可',
  villain: '反派萌可',
};

export const SERIES_ICON: Record<string, string> = {
  guide: '💗',
  royal: '👑',
  mo: '🧊',
  key: '🔑',
  jewel: '💎',
  sweetie: '🍩',
  star: '🌠',
  princess: '👗',
  prince: '🤴',
  legend: '🍀',
  villain: '😈',
};

/** 系列排序：认识的系列按 SERIES_ORDER，其余排最后 */
export function seriesRank(cat: string): number {
  const i = (SERIES_ORDER as readonly string[]).indexOf(cat);
  return i >= 0 ? i : SERIES_ORDER.length;
}

export interface Grouped<T> {
  cat: string;
  label: string;
  icon: string;
  items: { item: T; index: number }[];
  captured: number;
}

/** 按系列分组；组内保持原顺序（集数 index+1 仍是原集数）。组按 SERIES_ORDER 排，空组丢弃。 */
export function groupBySeries<T extends { category?: string }>(
  list: T[],
  capturedIds: readonly string[],
  idOf: (x: T) => string
): Grouped<T>[] {
  const map = new Map<string, Grouped<T>>();
  list.forEach((item, index) => {
    const cat = item.category ?? 'guide';
    let g = map.get(cat);
    if (!g) {
      g = {
        cat,
        label: SERIES_LABEL[cat] ?? cat,
        icon: SERIES_ICON[cat] ?? '✨',
        items: [],
        captured: 0,
      };
      map.set(cat, g);
    }
    g.items.push({ item, index });
    if (capturedIds.includes(idOf(item))) g.captured += 1;
  });
  return [...map.values()].sort(
    (a, b) => seriesRank(a.cat) - seriesRank(b.cat) || b.items.length - a.items.length
  );
}

/** 这一组的状态：done 全部捕捉 / active 已解锁尚未全捕捉 / locked 还没轮到 */
export function seriesState(
  g: { items: unknown[]; captured: number },
  nextIndex: number,
  firstIndex: number
): 'done' | 'active' | 'locked' {
  if (g.captured > 0 && g.captured >= g.items.length) return 'done';
  if (firstIndex > nextIndex) return 'locked';
  return 'active';
}

/** 寻找下一只等待捕捉的章节在 summaries 里的下标（与 progress.nextIndex 同口径） */
export function nextChapterIndex<T extends { id: string }>(
  list: T[],
  capturedIds: readonly string[],
  idOf: (x: T) => string
): number {
  for (let i = 0; i < list.length; i++) if (!capturedIds.includes(idOf(list[i]))) return i;
  return -1;
}
