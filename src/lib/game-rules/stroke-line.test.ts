import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildStrokeRun,
  normalizeStrokeLevel,
  STROKE_LEVELS,
  STROKE_NAMES,
  totalStrokes,
  WORDS,
} from '@/lib/game-rules/stroke-line';

describe('笔画装配线规则层', () => {
  it('每个字的笔画数与 public/hanzi 的官方字形数据一致', () => {
    // 手写笔顺最容易犯的错是「少写一笔」，这里拿 hanzi-writer 的字形数据当尺子。
    const dir = path.resolve(process.cwd(), 'public/hanzi');
    let checked = 0;
    for (const w of WORDS) {
      const file = path.join(dir, w.char + '.json');
      if (!existsSync(file)) continue;
      const data = JSON.parse(readFileSync(file, 'utf8')) as { strokes?: unknown[] };
      expect(data.strokes?.length, w.char + ' 的笔画数').toBe(w.strokes.length);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('每个字都用到了已知笔画，且没有重复字', () => {
    const seen = new Set<string>();
    for (const w of WORDS) {
      expect(seen.has(w.char), w.char + ' 重复').toBe(false);
      seen.add(w.char);
      expect(w.strokes.length).toBeGreaterThan(0);
      for (const s of w.strokes) expect(STROKE_NAMES[s]).toBeTruthy();
    }
  });

  it('同一个种子生成同一局，不同种子生成不同的局', () => {
    const a = buildStrokeRun(2026, 1).map((r) => r.word.char);
    const b = buildStrokeRun(2026, 1).map((r) => r.word.char);
    expect(a).toEqual(b);
    const chars = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      chars.add(
        buildStrokeRun(seed, 3)
          .map((r) => r.word.char)
          .join('')
      );
    }
    expect(chars.size).toBeGreaterThan(1);
  });

  it('三档的块数 / 墨水 / 零件数与配置一致', () => {
    for (const lv of [1, 2, 3] as const) {
      const cfg = STROKE_LEVELS[lv - 1];
      const run = buildStrokeRun(88, lv);
      expect(run.length).toBe(cfg.goal);
      const chars = run.map((r) => r.word.char);
      expect(new Set(chars).size).toBe(chars.length);
      for (const r of run) {
        expect(r.parts.length).toBeGreaterThanOrEqual(Math.min(cfg.parts, 15));
        expect(r.parts.length).toBeLessThanOrEqual(15);
      }
    }
  });

  it('零件箱里一定有这个字要用到的每一笔', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const r of buildStrokeRun(seed, 3)) {
        for (const s of r.word.strokes) expect(r.parts).toContain(s);
      }
    }
  });

  it('订单台词报出字、短语和画数，但不说笔顺', () => {
    const run = buildStrokeRun(7, 2);
    for (const r of run) {
      expect(r.orderLine).toContain(r.word.char);
      expect(r.orderLine).toContain(r.word.phrase);
      expect(r.orderLine).toContain(String(r.word.strokes.length));
      expect(r.orderLine).toContain(r.word.pinyin);
      expect(r.customerName.length).toBeGreaterThan(0);
    }
    expect(totalStrokes(run)).toBe(run.reduce((n, r) => n + r.word.strokes.length, 0));
  });

  it('档位越界时钳到 1..3', () => {
    expect(normalizeStrokeLevel(undefined)).toBe(1);
    expect(normalizeStrokeLevel(0)).toBe(1);
    expect(normalizeStrokeLevel(2)).toBe(2);
    expect(normalizeStrokeLevel(9)).toBe(1);
    expect(normalizeStrokeLevel(3)).toBe(3);
  });
});
