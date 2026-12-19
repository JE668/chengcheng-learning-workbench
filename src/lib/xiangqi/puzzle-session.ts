import {
  allLegalMoves,
  applyMove,
  at,
  isCheckmate,
  legalMoves,
  type Board,
  type Move,
} from './board';
import { mateInOne } from './solver';

/**
 * 杀法题的判题（纯函数，不碰 DOM）。
 *
 * 为什么不直接比「标准答案」：同一步杀常常有好几种走法，孩子换个走法照样是杀，
 * 比文本会把他判错。这里用规则判：走完这一手，黑方是不是真的躲不掉了。
 *
 * - 一步杀（depth 1）：走完必须是将死。
 * - 两步杀（depth 2）：走完黑方每种应手都得留下一步杀，否则这手就是「让将溜走了」。
 */
export type JudgeReason = 'illegal' | 'not-mate' | 'escapable';

export interface JudgeResult {
  ok: boolean;
  /** 这一手已经把黑方杀死了（做题完成） */
  solved: boolean;
  reason?: JudgeReason;
}

function sameMove(a: Move, b: Move): boolean {
  return a.from.r === b.from.r && a.from.c === b.from.c && a.to.r === b.to.r && a.to.c === b.to.c;
}

export function judgeRedMove(board: Board, move: Move, depth: 1 | 2): JudgeResult {
  const piece = at(board, move.from);
  if (!piece || piece.side !== 'red') return { ok: false, solved: false, reason: 'illegal' };
  if (!legalMoves(board, move.from).some((m) => sameMove(m, move))) {
    return { ok: false, solved: false, reason: 'illegal' };
  }
  const after = applyMove(board, move);
  // 排局只认「将军 + 躲不掉」。黑方没棋走但没被将军是困毙，孩子看不出赢在哪，不算解出。
  if (isCheckmate(after, 'black')) return { ok: true, solved: true };
  if (depth === 1) return { ok: false, solved: false, reason: 'not-mate' };
  const replies = allLegalMoves(after, 'black');
  if (replies.length === 0) return { ok: false, solved: false, reason: 'not-mate' };
  const forced = replies.every((reply) => mateInOne(applyMove(after, reply)).length > 0);
  return forced ? { ok: true, solved: false } : { ok: false, solved: false, reason: 'escapable' };
}

/** 黑方应手：取第一条合法着法，保证同一个局面每次走法一致（孩子重试时局面不会跳）。 */
export function blackReply(board: Board): Move | null {
  return allLegalMoves(board, 'black')[0] ?? null;
}

/** 提示用：当前局面下第一手杀着（没有就返回 null）。 */
export function firstMate(board: Board): Move | null {
  return mateInOne(board)[0] ?? null;
}

export function reasonText(reason: JudgeReason): string {
  if (reason === 'illegal') return '这步棋走不了，红子只能按规则走。';
  if (reason === 'not-mate') return '将军了，但将还能躲——再想想哪一格没堵住。';
  return '将还能溜走：这一步没把黑方的退路全掐断。';
}
