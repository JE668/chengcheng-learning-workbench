import { allLegalMoves, applyMove, isCheckmate, isInCheck, type Board, type Move } from './board';

/**
 * 极简杀棋搜索：只回答一个问题 —— 「轮到红方，限 plies 步之内有杀吗？黑方怎么应都躲不掉吗？」
 *
 * 为什么需要它：杀法题的判题不能只比「标准答案」，孩子换一种同样成杀的走法也该算对。
 * 判题时把这一手走完，再用 findMate 看红方是否仍然必胜，就知道这手棋是不是「杀着」。
 * 盘面棋子很少（排局通常 3~6 子），深度 2 的分支只有几千个节点，够用。
 *
 * 先说「将军杀」：带将的杀法才是排局里要教的那种，困毙（无子可动）虽然按规则也算赢，
 * 但孩子看到的是「没将军，对面却没棋走了」，很容易学错。所以先严格找将死，找不到才退回困毙。
 */
export function findMate(b: Board, plies: number): Move[] | null {
  return searchMate(b, plies, true) ?? searchMate(b, plies, false);
}

function searchMate(b: Board, plies: number, requireCheck: boolean): Move[] | null {
  const moves = allLegalMoves(b, 'red');
  // 先试带将的着法：排局里的杀着几乎都是将军，这样能先把漂亮的解法挑出来
  const ordered = requireCheck
    ? moves
        .filter((m) => isInCheck(applyMove(b, m), 'black'))
        .concat(moves.filter((m) => !isInCheck(applyMove(b, m), 'black')))
    : moves;
  for (const m of ordered) {
    const after = applyMove(b, m);
    const replies = allLegalMoves(after, 'black');
    // 黑方一步都走不了：带将就是将死，不带将就是困毙（规则上也算赢）
    if (replies.length === 0) {
      if (!requireCheck || isInCheck(after, 'black')) return [m];
      continue;
    }
    if (plies <= 1) continue;
    let ok = true;
    let line: Move[] = [];
    for (const reply of replies) {
      const sub = searchMate(applyMove(after, reply), plies - 1, requireCheck);
      if (!sub) {
        ok = false;
        break;
      }
      if (line.length === 0) line = [reply].concat(sub);
    }
    if (ok) return [m].concat(line);
  }
  return null;
}

/**
 * 一步杀的全部杀着（提示「有几手能杀」时用）。
 *
 * 只认「将军 + 躲不掉」：黑方无子可动但没被将军是困毙，排局里不当作杀法教。
 */
export function mateInOne(b: Board): Move[] {
  return allLegalMoves(b, 'red').filter((m) => isCheckmate(applyMove(b, m), 'black'));
}
