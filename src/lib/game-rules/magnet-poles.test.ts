import { describe, expect, it } from 'vitest';
import {
  allLinked,
  buildMagnetRun,
  distanceToLinked,
  flipMagnet,
  linkOk,
  magnetConfig,
  normalizeMagnetLevel,
  MAGNET_LEVELS,
} from './magnet-poles';

describe('磁铁相吸相斥 · 规则层', () => {
  it('同种子同档位出同一批题，换种子就变', () => {
    const a = buildMagnetRun(777, 1);
    const b = buildMagnetRun(777, 1);
    const c = buildMagnetRun(778, 1);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('三档：排数 3/4/5，每排磁铁 3/4/5 块，关系牌比磁铁少一张', () => {
    [1, 2, 3].forEach((lv) => {
      const cfg = magnetConfig(lv);
      const rounds = buildMagnetRun(1000 + lv, lv);
      expect(rounds).toHaveLength(cfg.goal);
      for (const r of rounds) {
        expect(r.puzzle.initial).toHaveLength(cfg.size);
        expect(r.puzzle.links).toHaveLength(cfg.size - 1);
      }
    });
  });

  it('每排都真的能摆好：最少步数正好等于该排的 target', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = magnetConfig(lv);
      buildMagnetRun(4242 + lv, lv).forEach((r, i) => {
        expect(r.puzzle.target).toBe(cfg.flips[i]);
        expect(distanceToLinked(r.puzzle.initial, r.puzzle.links, r.puzzle.locked)).toBe(
          r.puzzle.target
        );
      });
    }
  });

  it('开局一定还没摆好，第一块被锁死翻不动', () => {
    const rounds = buildMagnetRun(99, 2);
    for (const r of rounds) {
      expect(r.puzzle.locked).toEqual([0]);
      expect(allLinked(r.puzzle.initial, r.puzzle.links)).toBe(false);
      // 锁定块在广搜里不可翻：距离不受它影响
      const flipped = flipMagnet(r.puzzle.initial, 0);
      expect(flipped[0]).toBe(-r.puzzle.initial[0]);
    }
  });

  it('同号朝右相吸、异号朝右相斥', () => {
    expect(linkOk(1, 1, 'attract')).toBe(true);
    expect(linkOk(1, -1, 'attract')).toBe(false);
    expect(linkOk(1, -1, 'repel')).toBe(true);
    expect(linkOk(-1, 1, 'repel')).toBe(true);
    expect(allLinked([1, 1], ['attract'])).toBe(true);
    expect(allLinked([1, 1], ['repel'])).toBe(false);
  });

  it('题面只报关系牌与步数，不直接给出朝向；档位越界会钳到 1~3', () => {
    const [first] = buildMagnetRun(7, 3);
    expect(first.prompt).toContain('最少翻 ' + first.puzzle.target + ' 下');
    expect(first.prompt).toContain('关系牌');
    expect(first.prompt).not.toContain('N');
    expect(normalizeMagnetLevel(0)).toBe(1);
    expect(normalizeMagnetLevel(9)).toBe(3);
    expect(normalizeMagnetLevel(undefined)).toBe(1);
    expect(MAGNET_LEVELS).toHaveLength(3);
  });
});
