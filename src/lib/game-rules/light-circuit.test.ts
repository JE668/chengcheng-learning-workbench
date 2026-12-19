import { describe, expect, it } from 'vitest';
import {
  CIRCUIT_LEVELS,
  buildCircuitRun,
  circuitConfig,
  distanceToLit,
  flipSwitch,
  groupSatisfied,
  isLit,
  normalizeCircuitLevel,
  switchCount,
} from './light-circuit';

describe('light-circuit 造题', () => {
  it('同一种子造出同一套电路', () => {
    expect(buildCircuitRun(20261224, 2)).toEqual(buildCircuitRun(20261224, 2));
    expect(buildCircuitRun(20261224, 2)).not.toEqual(buildCircuitRun(20261225, 2));
  });

  it('三档的灯数与开关数', () => {
    const l1 = buildCircuitRun(11, 1);
    const l2 = buildCircuitRun(11, 2);
    const l3 = buildCircuitRun(11, 3);
    expect(l1).toHaveLength(3);
    expect(l2).toHaveLength(4);
    expect(l3).toHaveLength(5);
    expect(switchCount(l1[0].puzzle.groups)).toBe(4);
    expect(switchCount(l2[0].puzzle.groups)).toBe(6);
    expect(switchCount(l3[0].puzzle.groups)).toBe(8);
  });

  it('每盏灯开局都是灭的，最少步数等于设计的步数', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = CIRCUIT_LEVELS[lv - 1];
      const rounds = buildCircuitRun(4242, lv);
      let total = 0;
      rounds.forEach((round, i) => {
        const { puzzle } = round;
        expect(isLit(puzzle.initial, puzzle.groups)).toBe(false);
        expect(puzzle.target).toBe(cfg.flips[i]);
        expect(distanceToLit(puzzle.initial, puzzle.groups)).toBe(cfg.flips[i]);
        total += puzzle.target;
      });
      expect(total).toBeLessThanOrEqual(cfg.power);
    }
  });

  it('照最少步数拨，每盏灯都能点亮', () => {
    for (const seed of [7, 88, 999]) {
      for (const lv of [1, 2, 3] as const) {
        for (const round of buildCircuitRun(seed, lv)) {
          let states = round.puzzle.initial.slice();
          let steps = 0;
          while (!isLit(states, round.puzzle.groups)) {
            const before = distanceToLit(states, round.puzzle.groups);
            let moved = false;
            for (let i = 0; i < states.length && !moved; i += 1) {
              const next = flipSwitch(states, i);
              if (distanceToLit(next, round.puzzle.groups) < before) {
                states = next;
                moved = true;
              }
            }
            expect(moved).toBe(true);
            steps += 1;
            expect(steps).toBeLessThanOrEqual(round.puzzle.target);
          }
          expect(steps).toBe(round.puzzle.target);
        }
      }
    }
  });

  it('串联要全合上，并联合一个就够', () => {
    const series = { kind: 'series' as const, switches: [0, 1] };
    const parallel = { kind: 'parallel' as const, switches: [2, 3] };
    const groups = [series, parallel];
    expect(isLit([true, true, false, false], groups)).toBe(false);
    expect(isLit([false, true, true, false], groups)).toBe(false);
    expect(isLit([true, true, true, false], groups)).toBe(true);
    expect(groupSatisfied([true, true, false, false], series)).toBe(true);
    expect(groupSatisfied([false, false, false, false], parallel)).toBe(false);
    expect(distanceToLit([true, false, false, false], groups)).toBe(2);
    expect(distanceToLit([false, false, false, false], groups)).toBe(3);
  });

  it('提示卡写清组结构与最少步数', () => {
    const l1 = buildCircuitRun(31, 1)[0];
    const l3 = buildCircuitRun(31, 3)[0];
    expect(l1.prompt).toContain('路灯 1');
    expect(l1.prompt).toContain('串联的 2 个要全合上');
    expect(l1.prompt).toContain('并联的 2 个合一个就够');
    expect(l3.prompt).toContain('串联的 3 个要全合上');
    expect(l3.prompt).toContain('并联的 3 个合一个就够');
    expect(l1.prompt).toContain('最少拨 2 下');
  });

  it('档位钳制与配置取用', () => {
    expect(normalizeCircuitLevel(undefined)).toBe(1);
    expect(normalizeCircuitLevel(0)).toBe(1);
    expect(normalizeCircuitLevel(2.9)).toBe(2);
    expect(normalizeCircuitLevel(9)).toBe(3);
    expect(circuitConfig(3).name).toBe('大师');
    expect(circuitConfig(2).power).toBe(8);
  });
});
