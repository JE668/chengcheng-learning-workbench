import { describe, expect, it, beforeEach } from 'vitest';
import { canFocus, focusFirst, focusLink, focusRounds, readFocusTag } from './game-focus';
import { buildToneBakeRun, toneTag } from './game-rules/tone-detective';
import { buildHopRun, hopTag } from './game-rules/number-hop';
import { buildToneRun } from './game-rules/tone-slide';
import { slideTag } from './game-rules/more-tags';

// 「练这一类」：练习局的题序由规则层的 focus 参数重排。
// 关键约束有两条 —— ①重排只改顺序，不改题集；②同一条链接在服务端渲染时返回空串。

beforeEach(() => {
  window.history.replaceState({}, '', '/games/tone-detective');
});

describe('game-focus: 只练这一类', () => {
  it('练习局链接带上题型（URL 编码）', () => {
    expect(focusLink('tone-detective', '第 3 声')).toBe(
      '/games/tone-detective?focus=' + encodeURIComponent('第 3 声')
    );
  });

  it('从 URL 读题型；没有就空串，过长截到 12 个字', () => {
    expect(readFocusTag()).toBe('');
    window.history.replaceState({}, '', '/games/x?focus=' + encodeURIComponent('第 3 声'));
    expect(readFocusTag()).toBe('第 3 声');
    window.history.replaceState(
      {},
      '',
      '/games/x?focus=' + encodeURIComponent('一二三四五六七八九十十一十二十三')
    );
    expect(readFocusTag().length).toBe(12);
  });

  it('稳定分区：命中的排前面，其余保持原序', () => {
    const items = [
      { t: 'a', k: 'b' },
      { t: 'b', k: 'a' },
      { t: 'c', k: 'a' },
      { t: 'd', k: 'b' },
    ];
    const sorted = focusFirst(items, 'a', (x) => x.k);
    expect(sorted.map((x) => x.t)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('没有命中或没给题型就原样返回', () => {
    const items = [{ k: 'b' }, { k: 'c' }];
    expect(focusFirst(items, 'a', (x) => x.k)).toBe(items);
    expect(focusFirst(items, '', (x) => x.k)).toBe(items);
  });

  it('只有能整局重排的游戏给练习入口', () => {
    expect(canFocus('tone-detective')).toBe(true);
    expect(canFocus('castle-defense')).toBe(true);
    expect(canFocus('sudoku-isle')).toBe(false);
  });

  it('声调烤炉：练第三声时第三声的炉子全排前面，题集不变', () => {
    const plain = buildToneBakeRun(2026, 3);
    const focused = buildToneBakeRun(2026, 3, '第 3 声');
    expect(focused.length).toBe(plain.length);
    expect(focused.map((r) => r.id).sort()).toEqual(plain.map((r) => r.id).sort());
    const tags = focused.map((r) => toneTag(r.word));
    const third = tags.filter((t) => t === '第 3 声').length;
    expect(third).toBeGreaterThan(0);
    expect(tags.slice(0, third).every((t) => t === '第 3 声')).toBe(true);
  });

  it('青蛙跳：练十以内时十以内的站牌全排前面', () => {
    const focused = buildHopRun(777, 1, '十以内');
    const tags = focused.map((r) => hopTag(r));
    const inside = tags.filter((t) => t === '十以内').length;
    expect(inside).toBeGreaterThan(0);
    expect(tags.slice(0, inside).every((t) => t === '十以内')).toBe(true);
  });
});

describe('game-focus: 组件层重排（focusRounds）', () => {
  it('URL 带题型时把这一类排到前面，题集一个不差', () => {
    window.history.replaceState({}, '', '/games/tone-slide?focus=' + encodeURIComponent('第 3 声'));
    const rounds = buildToneRun(2026, 2);
    const focused = focusRounds(rounds, slideTag);
    expect(focused.length).toBe(rounds.length);
    expect(new Set(focused)).toEqual(new Set(rounds));
    const tags = focused.map(slideTag);
    const third = tags.filter((t) => t === '第 3 声').length;
    expect(third).toBeGreaterThan(0);
    expect(tags.slice(0, third).every((t) => t === '第 3 声')).toBe(true);
  });

  it('URL 没带题型就原样返回，不白跑一趟', () => {
    window.history.replaceState({}, '', '/games/tone-slide');
    const rounds = buildToneRun(2026, 2);
    expect(focusRounds(rounds, slideTag)).toBe(rounds);
  });
});
