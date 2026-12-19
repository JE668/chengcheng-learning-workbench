import { describe, expect, it } from 'vitest';
import { games } from '@/lib/moko';
import {
  buildGameReport,
  gameTitle,
  GAME_REPORT_RECENT_LIMIT,
  type GameRunFact,
} from '@/lib/game-report';

const A = games[0].id;
const B = games[1].id;
const TODAY = '2026-12-18';
const WEEK_START = '2026-12-12';

function fact(over: Partial<GameRunFact> = {}): GameRunFact {
  return { gameId: A, level: 1, score: 10, day: TODAY, startedAt: `${TODAY} 10:00:00`, ...over };
}

describe('buildGameReport', () => {
  it('没有战绩时全是零，不抛错', () => {
    const r = buildGameReport([], { today: TODAY, weekStart: WEEK_START });
    expect(r).toEqual({
      rows: [],
      totalPlays: 0,
      gamesPlayed: 0,
      todayPlays: 0,
      weekPlays: 0,
      totalStars: 0,
      recent: [],
    });
  });

  it('按游戏聚合成局数、最高分与最高档位', () => {
    const r = buildGameReport(
      [fact({ score: 30, level: 1 }), fact({ score: 12, level: 2 }), fact({ score: 45, level: 1 })],
      { today: TODAY, weekStart: WEEK_START }
    );
    expect(r.rows).toHaveLength(1);
    const row = r.rows[0];
    expect(row.gameId).toBe(A);
    expect(row.title).toBe(games[0].title);
    expect(row.plays).toBe(3);
    expect(row.best).toBe(45);
    expect(row.level).toBe(2);
    expect(r.totalPlays).toBe(3);
    expect(r.gamesPlayed).toBe(1);
  });

  it('星级口径与冒险地图一致：1 星起步、3 局 2 星、6 局且升档 3 星', () => {
    const once = buildGameReport([fact({ score: 8 })], { today: TODAY, weekStart: WEEK_START });
    expect(once.rows[0].stars).toBe(1);

    const three = buildGameReport([fact(), fact(), fact()], {
      today: TODAY,
      weekStart: WEEK_START,
    });
    expect(three.rows[0].stars).toBe(2);

    const six = buildGameReport(
      [
        fact({ level: 2 }),
        fact({ level: 2 }),
        fact({ level: 2 }),
        fact({ level: 2 }),
        fact({ level: 2 }),
        fact({ level: 2 }),
      ],
      { today: TODAY, weekStart: WEEK_START }
    );
    expect(six.rows[0].stars).toBe(3);

    // 6 局但没升档 → 只有 2 星（升档是满星的硬条件）
    const sixFlat = buildGameReport([fact(), fact(), fact(), fact(), fact(), fact()], {
      today: TODAY,
      weekStart: WEEK_START,
    });
    expect(sixFlat.rows[0].stars).toBe(2);
  });

  it('0 分的局算「玩过」但不给星', () => {
    const r = buildGameReport([fact({ score: 0 })], { today: TODAY, weekStart: WEEK_START });
    expect(r.rows[0].plays).toBe(1);
    expect(r.rows[0].best).toBe(0);
    expect(r.rows[0].stars).toBe(0);
  });

  it('今日 / 近 7 天按本地日边界统计，窗口外的局只计入总数', () => {
    const r = buildGameReport(
      [
        fact({ day: TODAY, startedAt: `${TODAY} 20:00:00` }),
        fact({ day: '2026-12-17', startedAt: '2026-12-17 20:00:00' }),
        fact({ day: WEEK_START, startedAt: `${WEEK_START} 08:00:00` }),
        fact({ day: '2026-12-11', startedAt: '2026-12-11 08:00:00' }),
      ],
      { today: TODAY, weekStart: WEEK_START }
    );
    expect(r.todayPlays).toBe(1);
    expect(r.weekPlays).toBe(3);
    expect(r.totalPlays).toBe(4);
  });

  it('排序：局数多的在前，局数相同看最高分，再相同按名字', () => {
    const r = buildGameReport(
      [
        fact({ gameId: B, score: 10 }),
        fact({ gameId: B, score: 10 }),
        fact({ gameId: A, score: 99 }),
      ],
      { today: TODAY, weekStart: WEEK_START }
    );
    expect(r.rows.map((x) => x.gameId)).toEqual([B, A]);
  });

  it('最近几局按开始时间倒序，默认取 5 条', () => {
    const facts: GameRunFact[] = [];
    for (let i = 0; i < 8; i++) {
      facts.push(
        fact({
          score: i,
          day: TODAY,
          startedAt: `${TODAY} 1${i}:00:00`,
        })
      );
    }
    const r = buildGameReport(facts, { today: TODAY, weekStart: WEEK_START });
    expect(r.recent).toHaveLength(GAME_REPORT_RECENT_LIMIT);
    expect(r.recent.map((x) => x.score)).toEqual([7, 6, 5, 4, 3]);

    const two = buildGameReport(facts, { today: TODAY, weekStart: WEEK_START, recentLimit: 2 });
    expect(two.recent.map((x) => x.score)).toEqual([7, 6]);
  });

  it('未知游戏 id 不丢数据，标题退回 id 本身', () => {
    const r = buildGameReport([fact({ gameId: 'retired-game' })], {
      today: TODAY,
      weekStart: WEEK_START,
    });
    expect(r.rows[0].title).toBe('retired-game');
    expect(r.totalPlays).toBe(1);
    expect(r.gamesPlayed).toBe(1);
  });

  it('gameTitle 对已知游戏给出中文名', () => {
    expect(gameTitle(A)).toBe(games[0].title);
    expect(gameTitle('nope')).toBe('nope');
  });

  it('每个游戏记最近 5 次成绩（旧 → 新），并算出本次 vs 上次', () => {
    const facts: GameRunFact[] = [1, 2, 3, 4, 5, 6].map((i) =>
      fact({ score: i * 10, startedAt: `${TODAY} 1${i}:00:00` })
    );
    const r = buildGameReport(facts, { today: TODAY, weekStart: WEEK_START });
    const row = r.rows[0];
    // 只留最后 5 次：20/30/40/50/60
    expect(row.recentScores).toEqual([20, 30, 40, 50, 60]);
    expect(row.trend.prev).toBe(50);
    expect(row.trend.delta).toBe(10);
    expect(row.trend.direction).toBe('up');
    expect(row.trend.best).toBe(60);
  });

  it('两个游戏的走势互不串味', () => {
    const r = buildGameReport(
      [
        fact({ gameId: A, score: 90, startedAt: `${TODAY} 10:00:00` }),
        fact({ gameId: A, score: 40, startedAt: `${TODAY} 11:00:00` }),
        fact({ gameId: B, score: 30, startedAt: `${TODAY} 12:00:00` }),
      ],
      { today: TODAY, weekStart: WEEK_START }
    );
    const a = r.rows.find((x) => x.gameId === A)!;
    const b = r.rows.find((x) => x.gameId === B)!;
    expect(a.recentScores).toEqual([90, 40]);
    expect(a.trend.direction).toBe('down');
    expect(a.trend.delta).toBe(-50);
    expect(b.recentScores).toEqual([30]);
    expect(b.trend.direction).toBe('first');
  });

  it('窗口内没有战绩的游戏不会出现在榜单上（空表不造假行）', () => {
    const r = buildGameReport([], { today: TODAY, weekStart: WEEK_START });
    expect(r.rows).toHaveLength(0);
  });
});
