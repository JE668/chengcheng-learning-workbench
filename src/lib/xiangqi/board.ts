export type Side = 'red' | 'black';
export type PieceType = 'K' | 'A' | 'B' | 'N' | 'R' | 'C' | 'P';

/** 一枚棋子。棋盘上不含「轮到谁走」之类的状态，纯位置数据。 */
export interface Piece {
  side: Side;
  type: PieceType;
}

export type Square = Piece | null;
/** 10 行 × 9 列。r=0 是黑方底线（屏幕上方），r=9 是红方底线（屏幕下方）。 */
export type Board = Square[][];

export interface Pos {
  r: number;
  c: number;
}

export interface Move {
  from: Pos;
  to: Pos;
}

export const ROWS = 10;
export const COLS = 9;

/** 开局摆法。大写红、小写黑，'.' 为空。 */
export const INITIAL_ROWS: string[] = [
  'rnbakabnr',
  '.........',
  '.c.....c.',
  'p.p.p.p.p',
  '.........',
  '.........',
  'P.P.P.P.P',
  '.C.....C.',
  '.........',
  'RNBAKABNR',
];

export const PIECE_NAMES: Record<Side, Record<PieceType, string>> = {
  red: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  black: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

export function emptyBoard(): Board {
  const b: Board = [];
  for (let r = 0; r < ROWS; r++) {
    const row: Square[] = [];
    for (let c = 0; c < COLS; c++) row.push(null);
    b.push(row);
  }
  return b;
}

/** 解析 10 行 9 列的字符棋盘；长度不对直接抛错（课程数据写错时要立刻炸，而不是静默空盘）。 */
export function parseBoard(rows: string[]): Board {
  if (rows.length !== ROWS) throw new Error('board rows must be ' + ROWS);
  const b = emptyBoard();
  rows.forEach((line, r) => {
    if (line.length !== COLS) throw new Error('row ' + r + ' must have ' + COLS + ' cols');
    for (let c = 0; c < COLS; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const type = ch.toUpperCase() as PieceType;
      if (!'KABNRCP'.includes(type)) throw new Error('bad piece ' + ch + ' at ' + r + ',' + c);
      b[r][c] = { side: ch === type ? 'red' : 'black', type };
    }
  });
  return b;
}

export function boardToRows(b: Board): string[] {
  return b.map((row) =>
    row
      .map((sq) => {
        if (!sq) return '.';
        return sq.side === 'red' ? sq.type : sq.type.toLowerCase();
      })
      .join('')
  );
}

export function cloneBoard(b: Board): Board {
  return b.map((row) => row.map((sq) => (sq ? { side: sq.side, type: sq.type } : null)));
}

export function inBoard(r: number, c: number): boolean {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

export function at(b: Board, p: Pos): Square {
  return inBoard(p.r, p.c) ? b[p.r][p.c] : null;
}

export function inPalace(side: Side, r: number, c: number): boolean {
  if (c < 3 || c > 5) return false;
  return side === 'red' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

export function initialBoard(): Board {
  return parseBoard(INITIAL_ROWS);
}

const ORTHO: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const KNIGHT: [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

function canLand(b: Board, side: Side, r: number, c: number): boolean {
  if (!inBoard(r, c)) return false;
  const sq = b[r][c];
  return !sq || sq.side !== side;
}

/**
 * 伪合法着法：只管棋子自己的走法（含蹩马腿、塞象眼、炮翻山、兵过河、九宫），
 * 不管「走完会不会自寻将军」——那一层在 legalMoves() 里过滤。
 */
export function pieceMoves(b: Board, from: Pos): Move[] {
  const piece = at(b, from);
  const out: Move[] = [];
  if (!piece) return out;
  const { side, type } = piece;
  const push = (r: number, c: number) => {
    if (canLand(b, side, r, c)) out.push({ from, to: { r, c } });
  };
  if (type === 'K') {
    for (const [dr, dc] of ORTHO) {
      const r = from.r + dr;
      const c = from.c + dc;
      if (inPalace(side, r, c)) push(r, c);
    }
    return out;
  }
  if (type === 'A') {
    for (const [dr, dc] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as [number, number][]) {
      const r = from.r + dr;
      const c = from.c + dc;
      if (inPalace(side, r, c)) push(r, c);
    }
    return out;
  }
  if (type === 'B') {
    for (const [dr, dc] of [
      [2, 2],
      [2, -2],
      [-2, 2],
      [-2, -2],
    ] as [number, number][]) {
      const r = from.r + dr;
      const c = from.c + dc;
      if (!inBoard(r, c)) continue;
      // 象不过河：红方只能在 r>=5，黑方只能 r<=4
      if (side === 'red' ? r < 5 : r > 4) continue;
      // 塞象眼：田字中心有子就走不了
      if (b[from.r + dr / 2][from.c + dc / 2]) continue;
      push(r, c);
    }
    return out;
  }
  if (type === 'N') {
    for (const [dr, dc] of KNIGHT) {
      const r = from.r + dr;
      const c = from.c + dc;
      if (!inBoard(r, c)) continue;
      // 蹩马腿：先直走一格再斜走，那一格（马腿）有子就走不动
      const legR = Math.abs(dr) === 2 ? from.r + dr / 2 : from.r;
      const legC = Math.abs(dc) === 2 ? from.c + dc / 2 : from.c;
      if (b[legR][legC]) continue;
      push(r, c);
    }
    return out;
  }
  if (type === 'R' || type === 'C') {
    for (const [dr, dc] of ORTHO) {
      let r = from.r + dr;
      let c = from.c + dc;
      while (inBoard(r, c) && !b[r][c]) {
        out.push({ from, to: { r, c } });
        r += dr;
        c += dc;
      }
      if (!inBoard(r, c)) continue;
      if (type === 'R') {
        if (b[r][c]!.side !== side) out.push({ from, to: { r, c } });
        continue;
      }
      // 炮吃子必须隔一个「炮架」：越过第一枚棋子后，碰到的下一枚敌子才能吃
      r += dr;
      c += dc;
      while (inBoard(r, c) && !b[r][c]) {
        r += dr;
        c += dc;
      }
      if (inBoard(r, c) && b[r][c]!.side !== side) out.push({ from, to: { r, c } });
    }
    return out;
  }
  // 兵/卒：向前一步；过河后可以左右一步（永远不能后退）
  const forward = side === 'red' ? -1 : 1;
  push(from.r + forward, from.c);
  const crossed = side === 'red' ? from.r <= 4 : from.r >= 5;
  if (crossed) {
    push(from.r, from.c - 1);
    push(from.r, from.c + 1);
  }
  return out;
}

export function findKing(b: Board, side: Side): Pos | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sq = b[r][c];
      if (sq && sq.type === 'K' && sq.side === side) return { r, c };
    }
  }
  return null;
}

/** 将帅照面：同一列、中间没有任何棋子 —— 这是「不能走」的局面，不是将军。 */
export function kingsFacing(b: Board): boolean {
  const red = findKing(b, 'red');
  const black = findKing(b, 'black');
  if (!red || !black || red.c !== black.c) return false;
  const from = Math.min(red.r, black.r) + 1;
  const to = Math.max(red.r, black.r);
  for (let r = from; r < to; r++) if (b[r][red.c]) return false;
  return true;
}

export function isAttacked(b: Board, p: Pos, bySide: Side): boolean {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sq = b[r][c];
      if (!sq || sq.side !== bySide) continue;
      // 帅的「飞将」不在这里算：将帅照面是「非法局面」，由 kingsFacing 单独判，
      // 混进 isAttacked 会让「走到对脸」看起来像「被将军」，提示文案就错了。
      for (const m of pieceMoves(b, { r, c })) {
        if (m.to.r === p.r && m.to.c === p.c) return true;
      }
    }
  }
  return false;
}

export function applyMove(b: Board, m: Move): Board {
  const next = cloneBoard(b);
  next[m.to.r][m.to.c] = next[m.from.r][m.from.c];
  next[m.from.r][m.from.c] = null;
  return next;
}

export function isInCheck(b: Board, side: Side): boolean {
  const king = findKing(b, side);
  if (!king) return true;
  return isAttacked(b, king, side === 'red' ? 'black' : 'red');
}

/** 合法着法 = 伪合法 ∩ 走完不自将 ∩ 走完将帅不照面。 */
export function legalMoves(b: Board, from: Pos): Move[] {
  const piece = at(b, from);
  if (!piece) return [];
  return pieceMoves(b, from).filter((m) => {
    // 将/帅不会被吃：无解的将军就是杀棋，棋局到此结束。
    // （isAttacked 走的是 pieceMoves，不受这条影响，所以将军判定照旧。）
    const target = b[m.to.r][m.to.c];
    if (target && target.type === 'K') return false;
    const next = applyMove(b, m);
    if (kingsFacing(next)) return false;
    return !isInCheck(next, piece.side);
  });
}

export function allLegalMoves(b: Board, side: Side): Move[] {
  const out: Move[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sq = b[r][c];
      if (sq && sq.side === side) out.push(...legalMoves(b, { r, c }));
    }
  }
  return out;
}

export function isCheckmate(b: Board, side: Side): boolean {
  return isInCheck(b, side) && allLegalMoves(b, side).length === 0;
}

export function isStalemate(b: Board, side: Side): boolean {
  return !isInCheck(b, side) && allLegalMoves(b, side).length === 0;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.r === b.r && a.c === b.c;
}

export function moveKey(m: Move): string {
  return m.from.r + ',' + m.from.c + '-' + m.to.r + ',' + m.to.c;
}

export function parseMoveKey(key: string): Move | null {
  const hit = /^(\d),(\d)-(\d),(\d)$/.exec(key);
  if (!hit) return null;
  const [a, b2, c, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3]), Number(hit[4])];
  return { from: { r: a, c: b2 }, to: { r: c, c: d } };
}

/** 把一条着法走完后的棋盘，以及被吃的子。 */
export function playMove(b: Board, m: Move): { board: Board; captured: Square } {
  const captured = b[m.to.r][m.to.c];
  return { board: applyMove(b, m), captured };
}
