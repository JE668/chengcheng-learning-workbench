import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { games } from '@/lib/moko';
import { buildGameReport, type GameRunFact } from '@/lib/game-report';
import GameReportCard from './GameReportCard';

const TODAY = '2026-12-18';
const WEEK_START = '2026-12-12';
const A = games[0].id;
const B = games[1].id;

function fact(over: Partial<GameRunFact> = {}): GameRunFact {
  return { gameId: A, level: 1, score: 20, day: TODAY, startedAt: `${TODAY} 09:00:00`, ...over };
}

function reportFrom(facts: GameRunFact[]) {
  return buildGameReport(facts, { today: TODAY, weekStart: WEEK_START });
}

describe('GameReportCard', () => {
  it('没有战绩时只显示空态，不渲染榜单', () => {
    render(<GameReportCard report={reportFrom([])} />);
    expect(screen.getByTestId('game-report')).toBeInTheDocument();
    expect(screen.getByTestId('report-empty').textContent).toContain('还没有闯关记录');
    expect(screen.queryByTestId('report-row-0')).toBeNull();
    expect(screen.queryByTestId('report-today')).toBeNull();
  });

  it('显示今日/近 7 天/玩过游戏三个数字与累计星数', () => {
    render(
      <GameReportCard
        report={reportFrom([
          fact({ score: 40 }),
          fact({ score: 15, day: '2026-12-15', startedAt: '2026-12-15 09:00:00' }),
          fact({ gameId: B, score: 8, day: '2026-12-01', startedAt: '2026-12-01 09:00:00' }),
        ])}
      />
    );
    expect(screen.getByTestId('report-today').textContent).toBe('1');
    expect(screen.getByTestId('report-week').textContent).toBe('2');
    expect(screen.getByTestId('report-games').textContent).toBe('2');
    // A 两局 1 星 + B 一局 1 星 = 2 星，满星 2 个游戏 × 3
    const stars = screen.getByTestId('report-stars').textContent ?? '';
    expect(stars).toContain('累计 2 / 6 星');
  });

  it('榜单按局数排序，冠军行显示游戏名、局数与最高分', () => {
    render(
      <GameReportCard
        report={reportFrom([
          fact({ score: 10 }),
          fact({ score: 55 }),
          fact({ score: 20 }),
          fact({ gameId: B, score: 5 }),
        ])}
      />
    );
    const first = screen.getByTestId('report-row-0');
    expect(first.textContent).toContain(games[0].title);
    expect(first.textContent).toContain('3 局 · 最高 55 分');
    const second = screen.getByTestId('report-row-1');
    expect(second.textContent).toContain(games[1].title);
  });

  it('最近几局显示中文日期与分数', () => {
    render(
      <GameReportCard
        report={reportFrom([
          fact({ score: 33, startedAt: `${TODAY} 21:00:00` }),
          fact({ score: 12, day: '2026-12-14', startedAt: '2026-12-14 20:00:00' }),
        ])}
      />
    );
    const first = screen.getByTestId('report-recent-0');
    expect(first.textContent).toContain('12月18日');
    expect(first.textContent).toContain('33 分');
    const second = screen.getByTestId('report-recent-1');
    expect(second.textContent).toContain('12月14日');
  });

  it('每个游戏给出涨跌徽章：进步 ↑、掉分 ↓、首局', () => {
    render(
      <GameReportCard
        report={reportFrom([
          fact({ gameId: A, score: 20, startedAt: `${TODAY} 09:00:00` }),
          fact({ gameId: A, score: 50, startedAt: `${TODAY} 10:00:00` }),
          fact({ gameId: B, score: 5, startedAt: `${TODAY} 11:00:00` }),
        ])}
      />
    );
    // A 两局（排名第一）：20 → 50，涨 30
    const up = screen.getByTestId('report-trend-0');
    expect(up.getAttribute('data-direction')).toBe('up');
    expect(up.getAttribute('data-delta')).toBe('30');
    expect(up.textContent).toContain('↑');
    // B 只玩过一局：首局
    const first = screen.getByTestId('report-trend-1');
    expect(first.getAttribute('data-direction')).toBe('first');
    expect(first.textContent).toContain('首局');
  });
});
