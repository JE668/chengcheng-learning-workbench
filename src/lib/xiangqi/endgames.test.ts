import { describe, expect, it } from 'vitest';
import { applyMove, isCheckmate, moveKey, type Board, type Side } from './board';
import { ENDGAMES, endgameBoard, endgameById } from './endgames';
import { bestMove } from './engine';

/** 让引擎替双方下，看红方能不能在步数上限内把黑方将死。 */
function engineWin(board: Board, goal: number, depth = 3) {
  let b = board;
  let side: Side = 'red';
  for (let i = 0; i < goal * 2; i += 1) {
    const m = bestMove(b, side, depth);
    if (!m) return { win: side === 'black', plies: i, board: b };
    b = applyMove(b, m);
    side = side === 'red' ? 'black' : 'red';
  }
  return { win: false, plies: goal * 2, board: b };
}

describe('残局关卡', () => {
  it('三关 id 不重复，按 id 能取回', () => {
    const ids = ENDGAMES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ENDGAMES.length).toBe(3);
    for (const e of ENDGAMES) expect(endgameById(e.id)).toBe(e);
  });

  it('每关盘面可解析，红方有车和帅，黑方有将', () => {
    for (const e of ENDGAMES) {
      const b = endgameBoard(e);
      const flat = e.board.join('');
      expect(flat).toContain('R');
      expect(flat).toContain('K');
      expect(flat).toContain('k');
      expect(b.length).toBe(10);
      expect(b[0].length).toBe(9);
    }
  });

  it('每关文案齐全，没有占位符', () => {
    for (const e of ENDGAMES) {
      for (const s of [e.title, e.tag, e.desc, e.enemy, e.hint]) {
        expect(s.trim().length).toBeGreaterThan(0);
        expect(s).not.toMatch(/TODO|TBD|xxx/);
      }
      expect(e.goal).toBeGreaterThan(0);
    }
  });

  it('每关都真的能赢：引擎替红方在步数上限内将死黑方', () => {
    for (const e of ENDGAMES) {
      const r = engineWin(endgameBoard(e), e.goal);
      expect(r.win, e.id + ' 在 ' + e.goal + ' 步内没能赢').toBe(true);
      expect(isCheckmate(r.board, 'black'), e.id + ' 收尾不是将死').toBe(true);
    }
  });

  it('引擎走法可复现：同一关连下两次，着法序列一致', () => {
    const e = ENDGAMES[0];
    const once = (() => {
      let b = endgameBoard(e);
      let side: Side = 'red';
      const line: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const m = bestMove(b, side, 3);
        if (!m) break;
        line.push(moveKey(m));
        b = applyMove(b, m);
        side = side === 'red' ? 'black' : 'red';
      }
      return line.join(' ');
    })();
    const twice = (() => {
      let b = endgameBoard(e);
      let side: Side = 'red';
      const line: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const m = bestMove(b, side, 3);
        if (!m) break;
        line.push(moveKey(m));
        b = applyMove(b, m);
        side = side === 'red' ? 'black' : 'red';
      }
      return line.join(' ');
    })();
    expect(once).toBe(twice);
  });
});
