import { describe, expect, it } from 'vitest';
import {
  TELLER_EVENTS,
  TELLER_LEVELS,
  buildTellerRun,
  cardText,
  minutesOfDay,
  normalizeTellerLevel,
  periodOf,
  sortedIds,
  tellerConfig,
  type TellerRound,
} from '@/lib/game-rules/time-teller';

const SEED = 777;

function times(round: TellerRound): number[] {
  return round.cards.map((c) => minutesOfDay(c.hour, c.minute));
}

describe('time-teller 造题', () => {
  it('同种子必得同一局，换种子换一局', () => {
    const a = buildTellerRun(SEED, 2);
    const b = buildTellerRun(SEED, 2);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const c = buildTellerRun(SEED + 1, 2);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('三档的轮数与每轮卡片数对得上配置', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = TELLER_LEVELS[lv - 1];
      const rounds = buildTellerRun(SEED, lv);
      expect(rounds.length).toBe(cfg.goal);
      for (const round of rounds) {
        expect(round.cards.length).toBe(cfg.size);
        for (const card of round.cards) {
          expect(cfg.minutes).toContain(card.minute);
        }
      }
    }
  });

  it('每轮时刻互不相同，卡片按时间升序，架子是同一批卡的乱序', () => {
    const rounds = buildTellerRun(SEED, 3);
    for (const round of rounds) {
      const ts = times(round);
      expect(new Set(ts).size).toBe(ts.length);
      const sorted = ts.slice().sort((x, y) => x - y);
      expect(ts).toEqual(sorted);
      const ids = round.cards.map((c) => c.id);
      expect(round.rack.slice().sort()).toEqual(ids.slice().sort());
      expect(round.rack.length).toBe(round.cards.length);
    }
  });

  it('sortedIds 就是把卡片按时间先后排出来的 id 序列', () => {
    const round = buildTellerRun(SEED, 1)[0];
    const ids = sortedIds(round);
    expect(ids.length).toBe(round.cards.length);
    const mins = ids.map((id) => {
      const card = round.cards.find((c) => c.id === id)!;
      return minutesOfDay(card.hour, card.minute);
    });
    expect(mins).toEqual(mins.slice().sort((x, y) => x - y));
  });

  it('卡片显示：数字档写 7:30，大师档写中文读法', () => {
    const card = { id: 'x', label: '起床', emoji: '🛏️', hour: 7, minute: 30 };
    expect(cardText(card, false)).toBe('7:30');
    expect(cardText(card, true)).toBe('七点半');
    const early = { id: 'y', label: '刷牙', emoji: '🪥', hour: 9, minute: 5 };
    expect(cardText(early, false)).toBe('9:05');
    expect(cardText(early, true)).toBe('九点五分');
    expect(TELLER_LEVELS[2].spoken).toBe(true);
    expect(TELLER_LEVELS[0].spoken).toBe(false);
  });

  it('时段名与档位钳制', () => {
    expect(periodOf(7)).toBe('早上');
    expect(periodOf(12)).toBe('中午');
    expect(periodOf(15)).toBe('下午');
    expect(periodOf(20)).toBe('晚上');
    expect(normalizeTellerLevel(undefined)).toBe(1);
    expect(normalizeTellerLevel(0)).toBe(1);
    expect(normalizeTellerLevel(2.7)).toBe(2);
    expect(normalizeTellerLevel(9)).toBe(3);
    expect(tellerConfig(9).name).toBe('大师');
  });

  it('事件表自洽：每件事都有名字和表情，时间区间合法', () => {
    expect(TELLER_EVENTS.length).toBeGreaterThanOrEqual(12);
    for (const ev of TELLER_EVENTS) {
      expect(ev.label.length).toBeGreaterThan(0);
      expect(ev.emoji.length).toBeGreaterThan(0);
      expect(ev.from).toBeGreaterThanOrEqual(6);
      expect(ev.to).toBeGreaterThan(ev.from);
      expect(ev.to).toBeLessThanOrEqual(22);
    }
  });
});
