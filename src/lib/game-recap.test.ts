import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildRecap,
  loadRecap,
  loadWeakTags,
  recapSummary,
  saveRecap,
  RecapAnswer,
} from '@/lib/game-recap';

function ans(q: number, ok: boolean, ms: number, streak: number, tag?: string): RecapAnswer {
  return { q, ok, ms, streak, tag };
}

describe('一局复盘 buildRecap', () => {
  it('没作答就没有复盘（避免空面板）', () => {
    const r = buildRecap([]);
    expect(r.lines).toEqual([]);
    expect(r.total).toBe(0);
    expect(r.slowest).toBeNull();
  });

  it('全对只夸一句，不堆建议', () => {
    const r = buildRecap([ans(1, true, 1200, 1), ans(2, true, 900, 2), ans(3, true, 1100, 3)]);
    expect(r.correct).toBe(3);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toContain('全对');
  });

  it('全对但每题都很慢，会补一句速度提醒', () => {
    const r = buildRecap([ans(1, true, 8000, 1), ans(2, true, 9000, 2)]);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1]).toContain('秒');
  });

  it('最慢的一题比平均慢很多时，单独指出来', () => {
    const r = buildRecap([ans(1, true, 1000, 1), ans(2, false, 9000, 0), ans(3, true, 1000, 1)]);
    expect(r.slowest).toEqual({ q: 2, ms: 9000 });
    expect(r.lines.join(' ')).toContain('第 2 题卡了 9.0 秒');
  });

  it('连击断点：断了之前的连击数写进复盘', () => {
    const r = buildRecap([
      ans(1, true, 800, 1),
      ans(2, true, 800, 2),
      ans(3, true, 800, 3),
      ans(4, false, 900, 0),
      ans(5, true, 800, 1),
    ]);
    expect(r.breakAt).toBe(4);
    expect(r.lines.join(' ')).toContain('连击 x3 在第 4 题断了');
  });

  it('同一题型错两次以上，指出薄弱题型', () => {
    const r = buildRecap([
      ans(1, false, 900, 0, '进位'),
      ans(2, false, 900, 0, '进位'),
      ans(3, true, 900, 1, '口诀'),
      ans(4, true, 900, 2, '口诀'),
    ]);
    expect(r.weakTag).toBe('进位');
    expect(r.lines.join(' ')).toContain('「进位」错了 2 次');
  });

  it('正确率不到一半时建议回上一档', () => {
    const r = buildRecap([ans(1, false, 900, 0), ans(2, false, 900, 0), ans(3, true, 900, 1)]);
    expect(r.lines.join(' ')).toContain('回上一档');
  });

  it('最多三行，结算页不会变成试卷分析', () => {
    const r = buildRecap([
      ans(1, false, 9000, 0, '进位'),
      ans(2, false, 9000, 0, '进位'),
      ans(3, false, 9000, 0, '进位'),
    ]);
    expect(r.lines.length).toBeLessThanOrEqual(3);
  });
});

describe('复盘落盘 saveRecap / loadRecap', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('存进去再读出来是同一份', () => {
    const r = buildRecap([ans(1, true, 900, 1), ans(2, false, 900, 0)]);
    saveRecap('math-challenge', r);
    const back = loadRecap('math-challenge');
    expect(back?.lines).toEqual(r.lines);
    expect(back?.correct).toBe(1);
    expect(back?.total).toBe(2);
  });

  it('没有复盘时返回 null；空文案不落盘', () => {
    expect(loadRecap('nothing-here')).toBeNull();
    saveRecap('nothing-here', buildRecap([]));
    expect(loadRecap('nothing-here')).toBeNull();
  });

  it('坏数据不影响结算页', () => {
    localStorage.setItem('cc:gaRecap:v1:broken', '{oops');
    expect(loadRecap('broken')).toBeNull();
  });

  it('summary 把几行拼成一句', () => {
    const r = buildRecap([ans(1, false, 900, 0), ans(2, true, 900, 1)]);
    expect(recapSummary(r)).toBe(r.lines.join(' '));
  });
});

describe('薄弱题型批量读', () => {
  beforeEach(() => localStorage.clear());

  it('只收集真的留了薄弱题型的游戏', () => {
    saveRecap(
      'tone-detective',
      buildRecap([
        ans(1, false, 900, 0, '第 3 声'),
        ans(2, false, 900, 0, '第 3 声'),
        ans(3, true, 900, 1),
      ])
    );
    saveRecap('clock-shop', buildRecap([ans(1, true, 900, 1), ans(2, true, 900, 2)]));
    expect(loadWeakTags(['tone-detective', 'clock-shop', 'nothing-here'])).toEqual({
      'tone-detective': '第 3 声',
    });
  });
});
