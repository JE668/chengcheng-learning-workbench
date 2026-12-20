import {
  allLegalMoves,
  applyMove,
  at,
  findKing,
  isInCheck,
  type Board,
  type Move,
  type Side,
} from './board';

/**
 * 极简对弈引擎（纯函数，不碰 DOM，也不摇骰子）。
 *
 * 只为一件事服务：残局里让萌可替黑方应手，而且要「同一局面永远走同一步」——
 * 孩子重来一遍时对面不能突然换招，否则他学到的不是棋理而是运气。
 *
 * 分支很小（残局通常 2~4 子），所以用 negamax + alpha-beta，深度 3 就够：
 * 萌可看得见「我这步走完，他下一步能不能将死我」。
 */
const VALUE: Record<string, number> = { K: 10000, R: 900, C: 450, N: 400, A: 200, B: 200, P: 100 };

/** 离最近一条边有几格：0 表示已经贴边。逼将就是要把它压到 0。 */
function edgeDistance(r: number, c: number): number {
  return Math.min(r, 9 - r, c, 8 - c);
}

/** 从红方视角给局面打分：分越高，红方越舒服。 */
export function evaluateRed(b: Board): number {
  let score = 0;
  for (let r = 0; r < 10; r += 1) {
    for (let c = 0; c < 9; c += 1) {
      const p = b[r][c];
      if (!p) continue;
      const v = VALUE[p.type] ?? 0;
      score += p.side === 'red' ? v : -v;
    }
  }
  const rk = findKing(b, 'red');
  const bk = findKing(b, 'black');
  if (!rk) return score - 50000;
  if (!bk) return score + 50000;
  // 黑将越贴边越危险；红帅越靠近黑将越能封住退路
  score -= edgeDistance(bk.r, bk.c) * 14;
  score -= (Math.abs(rk.r - bk.r) + Math.abs(rk.c - bk.c)) * 3;
  // 黑将的活动格越少越好（被封死就快将死了）
  score -= allLegalMoves(b, 'black').length * 4;
  return score;
}

function scoreMove(b: Board, m: Move): number {
  const victim = at(b, m.to);
  const attacker = at(b, m.from);
  let s = 0;
  if (victim) s += (VALUE[victim.type] ?? 0) - (VALUE[attacker?.type ?? 'P'] ?? 0) / 10;
  return s;
}

function orderMoves(b: Board, moves: Move[]): Move[] {
  return moves
    .map((m) => ({ m, s: scoreMove(b, m) }))
    .sort(
      (x, y) =>
        y.s - x.s ||
        `${x.m.from.r}${x.m.from.c}${x.m.to.r}${x.m.to.c}`.localeCompare(
          `${y.m.from.r}${y.m.from.c}${y.m.to.r}${y.m.to.c}`
        )
    )
    .map((x) => x.m);
}

/**
 * negamax：返回「轮 side 走时」的分数（正数对 side 有利）。
 * 终局直接给 ±MATE，depth 越小分越高——越早将死越好，越晚被将死也越好。
 */
function negamax(b: Board, side: Side, depth: number, alpha: number, beta: number): number {
  const foe: Side = side === 'red' ? 'black' : 'red';
  // 一步都走不了就是输了：被将死算输，困毙（没被将军但无棋可走）按规则也算输。
  // 两种都写成「轮到的这方输」，孩子看到的都是「黑方没棋走了」，不用分。
  const moves = orderMoves(b, allLegalMoves(b, side));
  if (moves.length === 0) return -(100000 + depth) + (isInCheck(b, side) ? 0 : 100);
  if (depth <= 0) {
    const e = evaluateRed(b);
    return side === 'red' ? e : -e;
  }
  let best = -Infinity;
  let a = alpha;
  for (const m of moves) {
    const s = -negamax(applyMove(b, m), foe, depth - 1, -beta, -a);
    if (s > best) best = s;
    if (best > a) a = best;
    if (a >= beta) break;
  }
  return best;
}

/**
 * 替 side 选一步。同一局面永远返回同一步（并列时按着法编码排序）。
 * 已经无棋可走时返回 null。
 */
export function bestMove(b: Board, side: Side, depth = 3): Move | null {
  const foe: Side = side === 'red' ? 'black' : 'red';
  const moves = orderMoves(b, allLegalMoves(b, side));
  if (moves.length === 0) return null;
  let best: Move | null = null;
  let bestScore = -Infinity;
  for (const m of moves) {
    const s = -negamax(applyMove(b, m), foe, depth - 1, -Infinity, Infinity);
    if (s > bestScore) {
      bestScore = s;
      best = m;
    }
  }
  return best;
}
