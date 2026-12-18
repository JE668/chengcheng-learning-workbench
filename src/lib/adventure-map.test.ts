import { describe, expect, it } from 'vitest';
import { games } from '@/lib/moko';
import {
  levelStatuses,
  mapSummary,
  requiredProsperity,
  starMarks,
  starsFor,
  type GameStat,
} from '@/lib/adventure-map';

const stat = (p: Partial<GameStat> = {}): GameStat => ({ best: 0, plays: 0, level: 1, ...p });

describe('冒险地图纯逻辑', () => {
  it('前 3 关常开，之后每关 +5 繁荣度', () => {
    expect(requiredProsperity(0)).toBe(0);
    expect(requiredProsperity(2)).toBe(0);
    expect(requiredProsperity(3)).toBe(5);
    expect(requiredProsperity(7)).toBe(25);
  });

  it('星星按「通关 / 坚持 / 进阶」给', () => {
    expect(starsFor(stat())).toBe(0);
    expect(starsFor(stat({ best: 10, plays: 1 }))).toBe(1);
    expect(starsFor(stat({ best: 10, plays: 3 }))).toBe(2);
    expect(starsFor(stat({ best: 10, plays: 6, level: 1 }))).toBe(2);
    expect(starsFor(stat({ best: 10, plays: 6, level: 2 }))).toBe(3);
  });

  it('没有任何记录时：22 关都在，前 3 关可玩', () => {
    const list = levelStatuses({}, 0);
    expect(list).toHaveLength(games.length);
    expect(list.slice(0, 3).every((l) => l.unlocked)).toBe(true);
    expect(list[3].unlocked).toBe(false);
    expect(list[3].shortfall).toBe(5);
    expect(list.every((l) => !l.cleared && l.stars === 0)).toBe(true);
  });

  it('繁荣度按阶梯解锁并算出还差多少', () => {
    const list = levelStatuses({}, 15);
    expect(list.slice(0, 6).every((l) => l.unlocked)).toBe(true);
    expect(list[6].unlocked).toBe(false);
    expect(list[6].shortfall).toBe(5);
    expect(list[21].shortfall).toBe(80);
  });

  it('通关状态与最佳分来自每局统计', () => {
    const id = games[0].id;
    const list = levelStatuses({ [id]: stat({ best: 42, plays: 2 }) }, 0);
    expect(list[0].cleared).toBe(true);
    expect(list[0].best).toBe(42);
    expect(list[0].stars).toBe(1);
  });

  it('下一个目标优先「已解锁但没通关」的关', () => {
    const ids = games.slice(0, 3).map((g) => g.id);
    const stats = { [ids[0]]: stat({ best: 30, plays: 6, level: 2 }) };
    const summary = mapSummary(levelStatuses(stats, 0));
    expect(summary.nextIndex).toBe(1);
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

    const full: Record<string, GameStat> = {};
    games.forEach((g) => {
      full[g.id] = stat({ best: 10, plays: 6, level: 2 });
    });
    expect(mapSummary(levelStatuses(full, 999)).nextIndex).toBeNull();
  });

  it('星级用实心/空心星展示', () => {
    expect(starMarks(0)).toBe('☆☆☆');
    expect(starMarks(2)).toBe('★★☆');
    expect(starMarks(3)).toBe('★★★');
  });
});
