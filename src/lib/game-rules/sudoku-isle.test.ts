import { describe, it, expect } from 'vitest';
import {
  SUDOKU_LEVELS,
  buildSudokuPuzzle,
  countSudokuSolutions,
  normalizeSudokuLevel,
  sudokuBox,
  sudokuConfig,
  type SudokuPuzzle,
} from './sudoku-isle';

/** 每一行、每一列、每一宫都必须是 1..size 的一个排列。 */
function expectLatinSquare(p: SudokuPuzzle) {
  const { size, boxRows, boxCols } = p;
  const full: number[] = [];
  for (let i = 0; i < size * size; i++) full.push(p.given[i] || p.solution[i]);
  for (let r = 0; r < size; r++) {
    const row = Array.from({ length: size }, (_, c) => full[r * size + c]).sort();
    expect(row).toEqual(Array.from({ length: size }, (_, i) => i + 1));
  }
  for (let c = 0; c < size; c++) {
    const col = Array.from({ length: size }, (_, r) => full[r * size + c]).sort();
    expect(col).toEqual(Array.from({ length: size }, (_, i) => i + 1));
  }
  for (let br = 0; br < size; br += boxRows) {
    for (let bc = 0; bc < size; bc += boxCols) {
      const box: number[] = [];
      for (let r = br; r < br + boxRows; r++) {
        for (let c = bc; c < bc + boxCols; c++) box.push(full[r * size + c]);
      }
      expect(box.sort()).toEqual(Array.from({ length: size }, (_, i) => i + 1));
    }
  }
}

describe('sudoku-isle 规则层', () => {
  it('同一个种子生成同一盘，不同种子不同盘', () => {
    expect(buildSudokuPuzzle(4242, 1)).toEqual(buildSudokuPuzzle(4242, 1));
    const a = buildSudokuPuzzle(4242, 1);
    const b = buildSudokuPuzzle(4243, 1);
    expect(a.solution.join('')).not.toBe(b.solution.join(''));
  });

  it('三档尺寸与提示数：8 / 6 / 18 个提示，空格数是补集', () => {
    SUDOKU_LEVELS.forEach((cfg, i) => {
      const p = buildSudokuPuzzle(2026, i + 1);
      expect(p.size).toBe(cfg.size);
      const givens = p.given.filter((v) => v !== 0).length;
      expect(givens).toBe(cfg.givens);
      expect(p.blanks.length).toBe(cfg.size * cfg.size - cfg.givens);
    });
  });

  it('解本身是合法的拉丁方：每行每列每宫都是 1..size', () => {
    for (const seed of [1, 77, 2026]) expectLatinSquare(buildSudokuPuzzle(seed, 3));
    expectLatinSquare(buildSudokuPuzzle(2026, 1));
  });

  it('每一盘都只有唯一解（40 个种子 × 三档全扫）', () => {
    for (let lv = 1; lv <= 3; lv++) {
      for (let seed = 1; seed <= 40; seed++) {
        const p = buildSudokuPuzzle(seed * 31 + lv, lv);
        expect(countSudokuSolutions(p, 2)).toBe(1);
      }
    }
  });

  it('提示格与解一致，空格是 0，空格清单按行优先且不重复', () => {
    const p = buildSudokuPuzzle(9, 2);
    p.given.forEach((v, i) => {
      if (v !== 0) expect(v).toBe(p.solution[i]);
    });
    const seen = new Set<string>();
    for (const cell of p.blanks) {
      const key = cell.row + ',' + cell.col;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(p.given[cell.row * p.size + cell.col]).toBe(0);
    }
    const order = p.blanks.map((c) => c.row * 100 + c.col);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('点单台词只说规则、不说答案', () => {
    const p = buildSudokuPuzzle(2026, 3);
    expect(p.orderLine).toContain('1–6');
    // 除了「1–6」这个范围，台词里不该再出现任何数字（更不该出现解）
    expect(p.orderLine.replace('1–6', '')).not.toMatch(/[0-9]/);
  });

  it('宫号划分与关卡钳制', () => {
    const p = buildSudokuPuzzle(5, 3);
    expect(sudokuBox(p, 0, 0)).toBe(sudokuBox(p, 1, 2));
    expect(sudokuBox(p, 0, 0)).not.toBe(sudokuBox(p, 0, 3));
    expect(normalizeSudokuLevel(undefined)).toBe(1);
    expect(normalizeSudokuLevel(0)).toBe(1);
    expect(normalizeSudokuLevel(2.9)).toBe(2);
    expect(normalizeSudokuLevel(99)).toBe(3);
    expect(sudokuConfig(3).title).toBe('深水');
  });
});
