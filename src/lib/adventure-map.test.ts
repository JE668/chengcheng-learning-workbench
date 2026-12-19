import { describe, expect, it } from 'vitest';
import { games } from '@/lib/moko';
import {
  LAYER_UNLOCK_RATIO,
  MAP_LAYERS,
  layerIndexOf,
  layerStatuses,
  levelStatuses,
  mapSummary,
  requiredProsperity,
  starMarks,
  starsFor,
  type GameStat,
} from '@/lib/adventure-map';

const stat = (p: Partial<GameStat> = {}): GameStat => ({ best: 0, plays: 0, level: 1, ...p });
const idx = (id: string) => games.findIndex((g) => g.id === id);

describe('冒险地图分层', () => {
  it('5 个主题区把 33 个游戏全部排进去，不重不漏', () => {
    const flat = MAP_LAYERS.flatMap((l) => l.gameIds);
    expect(MAP_LAYERS).toHaveLength(5);
    expect(flat).toHaveLength(games.length);
    expect(new Set(flat).size).toBe(flat.length);
    expect([...flat].sort()).toEqual(games.map((g) => g.id).sort());
    expect(flat.every((id) => layerIndexOf(id) >= 0)).toBe(true);
  });

  it('第一层无前置，第二层要先通关上一层 60%', () => {
    const layers = layerStatuses({}, 0);
    expect(layers[0].unlocked).toBe(true);
    expect(layers[0].blockedBy).toBe('none');
    expect(layers[1].unlocked).toBe(false);
    expect(layers[1].blockedBy).toBe('cleared');
    expect(layers[1].clearedShortfall).toBe(
      Math.ceil(MAP_LAYERS[0].gameIds.length * LAYER_UNLOCK_RATIO)
    );
  });

  it('上一层通关够了还要看繁荣度', () => {
    const ids = MAP_LAYERS[0].gameIds;
    const need = Math.ceil(ids.length * LAYER_UNLOCK_RATIO);
    const stats: Record<string, GameStat> = {};
    ids.slice(0, need).forEach((id) => {
      stats[id] = stat({ best: 20, plays: 1 });
    });
    const layers = layerStatuses(stats, 0);
    expect(layers[0].cleared).toBe(need);
    expect(layers[1].clearedShortfall).toBe(0);
    expect(layers[1].blockedBy).toBe('prosperity');
    expect(layers[1].prosperityShortfall).toBe(10);
    expect(layers[1].unlocked).toBe(false);
  });

  it('层开了，层内关卡全部可玩，没开的层每关都锁着', () => {
    const ids = MAP_LAYERS[0].gameIds;
    const stats: Record<string, GameStat> = {};
    ids.slice(0, Math.ceil(ids.length * LAYER_UNLOCK_RATIO)).forEach((id) => {
      stats[id] = stat({ best: 20, plays: 1 });
    });
    const list = levelStatuses(stats, 10);
    const words = MAP_LAYERS[1].gameIds.map((id) => list.find((l) => l.id === id)!);
    expect(words.every((l) => l.unlocked && l.layerTitle === '字词集市')).toBe(true);
    const numbers = MAP_LAYERS[2].gameIds.map((id) => list.find((l) => l.id === id)!);
    expect(numbers.every((l) => !l.unlocked)).toBe(true);
    expect(numbers.every((l) => l.shortfall === 15 && l.need === 25)).toBe(true);
  });

  it('层进度按通关数与星星累加', () => {
    const ids = MAP_LAYERS[0].gameIds;
    const stats: Record<string, GameStat> = {
      [ids[0]]: stat({ best: 30, plays: 6, level: 2 }),
      [ids[1]]: stat({ best: 30, plays: 3 }),
      [ids[2]]: stat({ best: 30, plays: 1 }),
    };
    const layer = layerStatuses(stats, 0)[0];
    expect(layer.cleared).toBe(3);
    expect(layer.total).toBe(MAP_LAYERS[0].gameIds.length);
    expect(layer.stars).toBe(3 + 2 + 1);
  });

  it('单关门槛跟着所在层走', () => {
    expect(requiredProsperity(idx('pinyin-eliminate'))).toBe(0);
    expect(requiredProsperity(idx('character-match'))).toBe(10);
    expect(requiredProsperity(idx('math-challenge'))).toBe(25);
    expect(requiredProsperity(idx('sudoku-isle'))).toBe(45);
    expect(requiredProsperity(idx('castle-defense'))).toBe(70);
  });

  it('下一个目标优先「已解锁但没通关」，并给出 id', () => {
    const ids = MAP_LAYERS[0].gameIds;
    const stats = { [ids[0]]: stat({ best: 30, plays: 6, level: 2 }) };
    const summary = mapSummary(levelStatuses(stats, 0));
    expect(MAP_LAYERS[0].gameIds).toContain(summary.nextId);
    expect(summary.nextId).not.toBe(ids[0]);
    expect(summary.cleared).toBe(1);
    expect(summary.stars).toBe(3);
    expect(summary.allCleared).toBe(false);
  });

  it('全通关后指向还没满星的关，全满星则为 null', () => {
    const stats: Record<string, GameStat> = {};
    games.forEach((g, i) => {
      stats[g.id] = stat({ best: 10, plays: i === 5 ? 1 : 6, level: 2 });
    });
    const summary = mapSummary(levelStatuses(stats, 999));
    expect(summary.allCleared).toBe(true);
    expect(summary.nextIndex).toBe(5);
    expect(summary.nextId).toBe(games[5].id);

    const full: Record<string, GameStat> = {};
    games.forEach((g) => {
      full[g.id] = stat({ best: 10, plays: 6, level: 2 });
    });
    expect(mapSummary(levelStatuses(full, 999)).nextId).toBeNull();
  });

  it('星星按「通关 / 坚持 / 进阶」给，用实心空心星展示', () => {
    expect(starsFor(stat())).toBe(0);
    expect(starsFor(stat({ best: 10, plays: 1 }))).toBe(1);
    expect(starsFor(stat({ best: 10, plays: 3 }))).toBe(2);
    expect(starsFor(stat({ best: 10, plays: 6, level: 1 }))).toBe(2);
    expect(starsFor(stat({ best: 10, plays: 6, level: 2 }))).toBe(3);
    expect(starMarks(0)).toBe('☆☆☆');
    expect(starMarks(2)).toBe('★★☆');
    expect(starMarks(3)).toBe('★★★');
  });
});
