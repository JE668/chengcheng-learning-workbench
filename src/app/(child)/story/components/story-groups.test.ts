import { describe, it, expect } from 'vitest';
import {
  SERIES_ICON,
  SERIES_LABEL,
  SERIES_ORDER,
  groupBySeries,
  nextChapterIndex,
  seriesRank,
  seriesState,
} from './story-groups';

interface Item {
  id: string;
  category?: string;
}

const LIST: Item[] = [
  { id: 'h1' },
  { id: 'a1', category: 'royal' },
  { id: 'a2', category: 'mo' },
  { id: 'a3', category: 'royal' },
  { id: 'a4', category: 'trouble' },
  { id: 'a5', category: 'guide' },
];

describe('萌可剧情 · 按系列分组', () => {
  it('没有 category 的章节归到 guide，未知系列排在已知系列之后', () => {
    const gs = groupBySeries(LIST, [], (x) => x.id);
    expect(gs.map((g) => g.cat)).toEqual(['guide', 'royal', 'mo', 'trouble']);
    expect(gs[0].items.map((x) => x.item.id)).toEqual(['h1', 'a5']);
    expect(gs[0].items.map((x) => x.index)).toEqual([0, 5]);
    expect(gs[0].label).toBe('引导萌可');
    expect(gs[3].label).toBe('trouble');
    expect(gs[3].icon).toBe('✨');
  });

  it('组内保持原顺序，组头统计已捕捉数量', () => {
    const gs = groupBySeries(LIST, ['a1', 'a3'], (x) => x.id);
    const royal = gs.find((g) => g.cat === 'royal')!;
    expect(royal.items.map((x) => x.item.id)).toEqual(['a1', 'a3']);
    expect(royal.captured).toBe(2);
    expect(gs.find((g) => g.cat === 'mo')!.captured).toBe(0);
  });

  it('三个系列状态：全捕捉 done、轮到了 active、还没轮到 locked', () => {
    expect(seriesState({ items: [1, 2], captured: 2 }, 1, 0)).toBe('done');
    expect(seriesState({ items: [1, 2], captured: 0 }, 1, 1)).toBe('active');
    expect(seriesState({ items: [1, 2], captured: 0 }, 1, 2)).toBe('locked');
    expect(seriesState({ items: [1, 2], captured: 1 }, 1, 2)).toBe('locked');
  });

  it('每个系列都有中文名与图标，排序覆盖全部', () => {
    for (const cat of SERIES_ORDER) {
      expect(SERIES_LABEL[cat]).toBeTruthy();
      expect(SERIES_ICON[cat]).toBeTruthy();
      expect(seriesRank(cat)).toBeLessThan(SERIES_ORDER.length);
    }
    expect(seriesRank('unknown')).toBe(SERIES_ORDER.length);
  });

  it('nextChapterIndex 找第一集还没捕捉的章节，全捕捉返回 -1', () => {
    expect(nextChapterIndex(LIST, ['h1', 'a1'], (x) => x.id)).toBe(2);
    expect(nextChapterIndex(LIST, [], (x) => x.id)).toBe(0);
    expect(
      nextChapterIndex(
        LIST,
        LIST.map((x) => x.id),
        (x) => x.id
      )
    ).toBe(-1);
  });
});
